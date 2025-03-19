import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import sharp from 'sharp';
import fileType from 'file-type';
import { pipeline } from 'stream/promises';
import { spawn } from 'child_process';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import TechnicalError from '../utils/TechnicalError.js';
import NotFoundError from '../utils/NotFoundError.js';
import cleanPlatform from '../utils/cleanPlatform.js';
import UnsupportedFormatError from '../utils/UnsupportedFormatError.js';
import { toReadable } from '../utils/currency.js';

import contractSvc from './ContractService.js';
import imgSvc from './ImgService.js';

import config from '../config.js';

const VAT_RATE = 0.2;

const ASSET_TYPE = {
  DEFAULT_IMG: 'default-img',
  IMG: 'img',
  VIDEO: 'video',
  CERTIFICATE: 'certificate',
  MODEL3D: 'model3d',
  EPUB: 'epub',
};
const ASSET_PREVIEW_WIDTH = 600;

const IMG_FORMATS = ['svg', 'gif', 'png', 'jpg', 'webp'];
const VIDEO_FORMATS = ['mp4'];
const CERTIFICATE_FORMATS = ['pdf'];
const MODEL3D_FORMATS = ['glb'];
const EPUB_FORMATS = ['epub'];

const ELLIPTIC_CURVE = 'prime256v1';
const ALGORITHM = 'aes-256-cbc';

const WB_PUB_KEY_HEX = crypto.createECDH(ELLIPTIC_CURVE).setPrivateKey(
  config.asset.private_key_hex,
  'hex',
).getPublicKey('hex');

function exclusiveContentSorter(a, b) {
  // Default img always comes first. After that, it's lexical order.
  if (a.type === ASSET_TYPE.DEFAULT_IMG) {
    return -1;
  }
  if (b.type === ASSET_TYPE.DEFAULT_IMG) {
    return 1;
  }
  if (a.name < b.name) {
    return -1;
  }
  if (a.name > b.name) {
    return 1;
  }
  return 0;
}

async function deleteAssetAndFile(editionId, rank, name) {
  logger.debug(`Deleting asset ${editionId}/${rank}/${name}`);
  const fileName = rank > 0 ? `${rank}-${name}` : name;
  const file = path.join(
    config.asset.folder,
    'private',
    editionId,
    fileName,
  );
  await fs.promises.rm(file, { force: true });
  const [res] = await sql.query(
    'DELETE FROM asset WHERE edition_id=? AND rank=? AND name=?',
    [editionId, rank, name],
  );
  sql.checkDelete(res, `Delete asset ${editionId}/${rank}/${name}`);
}

async function deleteAsset(editionId, name, rank = 0) {
  const [rows] = await sql.query(
    'SELECT name FROM asset WHERE edition_id=? AND rank=?',
    [editionId, rank],
  );
  await Promise.all(rows.filter((r) => {
    const { name: nameNoExt } = path.parse(r.name);
    return nameNoExt === name;
  }).map((r) => deleteAssetAndFile(editionId, rank, r.name)));
}

async function deleteBurnImgAndAsset(editionId, rank) {
  await imgSvc.deleteBurnImg(editionId, rank);
  const query = 'SELECT name FROM asset WHERE edition_id=? AND rank=?';
  const [rows] = await sql.query(query, [editionId, rank]);
  await Promise.all(rows.map(
    (row) => deleteAssetAndFile(editionId, rank, row.name),
  ));
  logger.info(`Cleaned up assets for ${editionId}/${rank}`);
}

function thumbnail(editionId, nameNoExt, dns) {
  return `https://${dns}/img/edition/${editionId}-${encodeURIComponent(nameNoExt)}.webp`;
}

function trailer(editionId, nameNoExt, dns) {
  return `https://${dns}/img/edition/${editionId}-${encodeURIComponent(nameNoExt)}-trailer.mp4`;
}

function invoiceFileName(invoiceId) {
  return invoiceId.toString().padStart(7, '0');
}

function invoice(invoiceId, dns, invoicerFolder) {
  return `https://${dns}/invoices/${invoicerFolder}/${invoiceFileName(invoiceId)}.pdf`;
}

function resizePreviewTask(stream, noExtFileName) {
  const fileName = path.join(
    config.asset.folder,
    'img',
    'edition',
    `${noExtFileName}.webp`,
  );
  logger.debug(`Resizing and converting to webp ${fileName}`);
  const resizer = sharp({ pages: -1 }).resize({ width: ASSET_PREVIEW_WIDTH })
    .webp();
  return new Promise((resolve) => {
    const writeStream = fs.createWriteStream(fileName);
    writeStream.on('finish', () => { resolve(); });
    stream.pipe(resizer).pipe(writeStream);
  });
}

function assetPreviewTask(stream, noExtFileName, dns) {
  const fileName = path.join(
    config.asset.folder,
    'img',
    'edition',
    `${noExtFileName}.webp`,
  );
  logger.debug(`Resizing, marking (${dns}) and converting to webp ${fileName}`);
  const resizer = sharp({ pages: -1 }).resize({ width: ASSET_PREVIEW_WIDTH })
    .composite([{
      input: `resources/${cleanPlatform(dns)}/low-res-extract.png`,
      gravity: 'south',
    }]).webp();
  return new Promise((resolve) => {
    const writeStream = fs.createWriteStream(fileName);
    writeStream.on('finish', () => { resolve(); });
    stream.pipe(resizer).pipe(writeStream);
  });
}

function copyFileTask(stream, destFolder, destName) {
  const fileName = path.join(config.asset.folder, destFolder, destName);
  logger.debug(`Copying file to ${fileName}`);
  return new Promise((resolve) => {
    const writeStream = fs.createWriteStream(fileName);
    let count = 0;
    stream.on('data', (chunk) => { count += chunk.length; });
    writeStream.on('finish', () => { resolve(count); });
    stream.pipe(writeStream);
  });
}

function thumbnailTask(stream, editionId, name) {
  const folder = path.join(config.asset.folder, 'img', 'edition');
  const fileName = path.join(
    folder,
    `${editionId}-${name}.webp`,
  );
  logger.debug(`Marking and converting to webp ${fileName}`);
  const marker = sharp().composite([{
    input: 'resources/play.png',
    gravity: 'center',
  }]).webp();
  return new Promise((resolve) => {
    const writeStream = fs.createWriteStream(fileName);
    writeStream.on('finish', () => { resolve(); });
    stream.pipe(marker).pipe(writeStream);
  });
}

async function getDNSByEdition(editionId) {
  const { dns } = await contractSvc.getContractByEdition(editionId);
  return dns;
}

async function encryptOneFile(
  editionId,
  rank,
  fileName,
  pubKey,
  oldPubKey,
  secret,
  oldSecret,
  iv,
  oldIv,
) {
  const cipher = crypto.createCipheriv(ALGORITHM, secret, iv);

  const outFolder = path.join(
    config.asset.folder,
    'exclusive',
    editionId.toString(),
    rank.toString(),
    pubKey,
  );
  const outFile = path.join(outFolder, fileName);
  const output = fs.createWriteStream(outFile);
  const originalFile = path.join(
    config.asset.folder,
    'private',
    editionId.toString(),
    fileName,
  );
  let pipe;
  if (config.asset.donotencrypt) {
    logger.debug(`Copy ${originalFile} to ${outFile}`);
    pipe = pipeline(fs.createReadStream(originalFile), output);
  } else if (oldPubKey) {
    const encryptedFile = path.join(
      config.asset.folder,
      'exclusive',
      editionId.toString(),
      rank.toString(),
      oldPubKey,
      fileName,
    );
    const decipher = crypto.createDecipheriv(ALGORITHM, oldSecret, oldIv);
    const encryptedStream = fs.createReadStream(encryptedFile);
    logger.debug(`Re-encrypt ${encryptedFile} to ${outFile}`);
    pipe = pipeline(encryptedStream, decipher, cipher, output);
  } else {
    logger.debug(`Encrypt ${originalFile} to ${outFile}`);
    pipe = pipeline(fs.createReadStream(originalFile), cipher, output);
  }
  try {
    const res = await pipe;
    return res;
  } catch (e) {
    logger.error(`Problem encrypting ${outFile} : ${e} ${e.stack}`);
    throw e;
  }
}

async function encryptAlreadyHosted(editionId, rank, fileName) {
  const andRank = rank ? ' AND rank=?' : '';
  const [rows] = await sql.query(
    `SELECT public_key, iv, rank FROM burn
     WHERE edition_id=? AND public_key IS NOT NULL ${andRank}`,
    [editionId, rank],
  );
  if (rows.length === 0) {
    logger.info(`No burn hosted. No need to encrypt ${fileName}`);
    return;
  }
  const tasks = rows.map((row) => {
    const ecdh = crypto.createECDH(ELLIPTIC_CURVE);
    ecdh.setPrivateKey(config.asset.private_key_hex, 'hex');
    const secret = ecdh.computeSecret(row.public_key, 'hex');
    return encryptOneFile(
      editionId,
      row.rank,
      fileName,
      `0x${row.public_key.toString('hex')}`,
      undefined,
      secret,
      undefined,
      row.iv,
      undefined,
    );
  });
  await Promise.all(tasks);
}

class TooManyMainAssetError extends Error {}

async function getCurrentMainName(editionId) {
  const [rows] = await sql.query(
    `SELECT name FROM asset
     WHERE edition_id=? AND type="default-img" AND rank=0`,
    [editionId],
  );
  if (rows.length === 0) {
    return undefined;
  }
  if (rows.length > 1) {
    throw new TooManyMainAssetError(
      `Main assets for ${editionId}: ${rows.map((r) => r.name).join(',')}`,
    );
  }
  const { name } = path.parse(rows[0].name);
  return name;
}

async function setAsset(
  editionId,
  suggestedName,
  fileStream,
  thumbnailFileStream,
  trailerFileStream,
  rank,
  defaultAsset = false,
) {
  // Clean up name to avoid issues.
  const name = suggestedName.normalize('NFKD').replace(/[^A-Z0-9a-z_ -]/g, '')
    .replace(/ /g, '_');
  if (name.length === 0) {
    throw new TechnicalError('Invalid name: use only letters and numbers.');
  }
  const [dns, currentMainName, mainStream] = await Promise.all([
    getDNSByEdition(editionId),
    getCurrentMainName(editionId),
    fileType.stream(fileStream),
  ]);
  if (currentMainName && defaultAsset && currentMainName !== name) {
    throw new TooManyMainAssetError(`Current main asset: ${currentMainName}`);
  }
  const { ext: format, mime } = mainStream.fileType;
  let trailerStream;
  if (trailerFileStream) {
    trailerStream = await fileType.stream(trailerFileStream);
  }
  let thumbnailStream;
  if (thumbnailFileStream) {
    thumbnailStream = await fileType.stream(thumbnailFileStream);
  }
  const privateDir = path.join(
    config.asset.folder,
    'private',
    editionId.toString(),
  );
  await fs.promises.mkdir(privateDir, { recursive: true });
  // No await call before all tasks are built or copy gets corrupted.
  let type;
  const tasks = [];
  const nameWithExt = `${name}.${format}`;
  let fileName = nameWithExt;
  const isImage = IMG_FORMATS.includes(format);
  let specificThumbnail = false;
  if (defaultAsset && !isImage) {
    throw new UnsupportedFormatError('Only images for default asset.');
  } else if (isImage) {
    type = defaultAsset ? ASSET_TYPE.DEFAULT_IMG : ASSET_TYPE.IMG;
    //  Prepares thumbnail
    if (thumbnailFileStream === undefined) {
      tasks.push(assetPreviewTask(mainStream, `${editionId}-${name}`, dns));
    } else {
      specificThumbnail = true;
      const { ext: thumbnailFormat } = thumbnailStream.fileType;
      if (!IMG_FORMATS.includes(thumbnailFormat)) {
        throw new UnsupportedFormatError(
          `${thumbnailFormat} is not a valid Image thumbnail`,
        );
      }
      tasks.push(resizePreviewTask(thumbnailStream, `${editionId}-${name}`));
    }
  } else if (VIDEO_FORMATS.includes(format)) {
    type = ASSET_TYPE.VIDEO;
    if (trailerFileStream === undefined) {
      throw new UnsupportedFormatError('Video trailer must be provided');
    }
    const { ext: trailerFormat } = trailerStream.fileType;
    if (!VIDEO_FORMATS.includes(trailerFormat)) {
      throw new UnsupportedFormatError(
        `${trailerFormat} is not a valid Video trailer`,
      );
    }
    if (thumbnailFileStream === undefined) {
      throw new UnsupportedFormatError('Video thumbnail must be provided');
    }
    const { ext: thumbnailFormat } = thumbnailStream.fileType;
    if (!IMG_FORMATS.includes(thumbnailFormat)) {
      throw new UnsupportedFormatError(
        `${thumbnailFormat} is not a valid Video thumbnail`,
      );
    }
    // Copy trailer
    tasks.push(copyFileTask(
      trailerStream,
      path.join('img', 'edition'),
      `${editionId}-${name}-trailer.${trailerFormat}`,
    ));
    // Add cover on thumbnail and copy it
    tasks.push(thumbnailTask(thumbnailStream, editionId, name));
  } else if (CERTIFICATE_FORMATS.includes(format)) {
    if (rank === undefined) {
      throw new TechnicalError(`Certificates MUST have a rank. Got: ${rank}`);
    }
    type = ASSET_TYPE.CERTIFICATE;
    fileName = `${rank}-${nameWithExt}`;
    const [rows] = await sql.query(
      'SELECT edition_id, rank FROM burn WHERE edition_id=? AND rank=?',
      [editionId, rank],
    );
    //  Poor man's foreign key but cannot enforce at DB level (see SQL)
    if (rows.length !== 1) {
      throw new TechnicalError(`No burn for ${editionId}/${rank} => no cert`);
    }
  } else if (MODEL3D_FORMATS.includes(format)) {
    type = ASSET_TYPE.MODEL3D;
    if (thumbnailFileStream === undefined) {
      throw new UnsupportedFormatError('Thumbnail needed for 3D model');
    }
    const { ext: thumbnailFormat } = thumbnailStream.fileType;
    if (!IMG_FORMATS.includes(thumbnailFormat)) {
      throw new UnsupportedFormatError(
        `${thumbnailFormat} is not a valid 3D model thumbnail`,
      );
    }
    // Resize preview
    tasks.push(resizePreviewTask(thumbnailStream, `${editionId}-${name}`));
  } else if (EPUB_FORMATS.includes(format)) {
    type = ASSET_TYPE.EPUB;
    if (thumbnailFileStream === undefined) {
      throw new UnsupportedFormatError('Thumbnail needed for 3D model');
    }
    const { ext: thumbnailFormat } = thumbnailStream.fileType;
    if (!IMG_FORMATS.includes(thumbnailFormat)) {
      throw new UnsupportedFormatError(
        `${thumbnailFormat} is not a valid thumbnail for epub`,
      );
    }
    // Resize preview
    tasks.push(resizePreviewTask(thumbnailStream, `${editionId}-${name}`));
  } else {
    throw new UnsupportedFormatError(`${format} not supported for asset.`);
  }
  tasks.push(copyFileTask(
    mainStream,
    path.join('private', `${editionId}`),
    fileName,
  ));
  // Copy task resolves with size of copied file.
  const assetSize = (await Promise.all(tasks)).pop();
  // await allowed only beyond this point
  const [res] = await sql.query(
    `INSERT INTO asset (edition_id, type, rank, name, mime, size_bytes,
                        specific_preview)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE type=VALUES(type), mime=VALUES(mime),
                             size_bytes=VALUES(size_bytes)`,
    [editionId, type, rank === undefined ? 0 : rank, nameWithExt, mime,
      assetSize, specificThumbnail ? 1 : 0],
  );
  logger.debug(`Added asset: ${type}/${name} to ${editionId}/${rank}`);
  sql.checkInsertDupResult(res, `insert ASSET for ${editionId}/${name}`);
  const wrapupTasks = [encryptAlreadyHosted(editionId, rank, fileName)];
  await Promise.all(wrapupTasks);
  return {
    name,
    thumburl: rank === undefined ? thumbnail(editionId, name, dns) : undefined,
    rank,
    type,
    mimetype: mime,
    size: assetSize,
    trailerurl: trailerFileStream ? trailer(editionId, name, dns) : undefined,
  };
}

class EncryptionInProgressError extends Error {}

/**
 *  Updates DB and launches the re-encryption with openssl
 *  @param {string} editionId
 *  @param {integer} rank
 *  @param {string} newPubKey provided by new device starting with 0x
 */
async function changeBurnDevice(editionId, rank, newPubKey, deviceName) {
  let [rows] = await sql.query(
    `SELECT nft_id, public_key, iv, encryption_status
     FROM burn WHERE edition_id=? AND rank=?`,
    [editionId, rank],
  );
  if (rows[0].encryption_status === 'in-progress') {
    throw new EncryptionInProgressError(
      `Encryption of ${editionId}/${rank} already in progress`,
    );
  }
  const dbPubKey = rows[0].public_key;
  const oldPubKey = dbPubKey ? `0x${dbPubKey.toString('hex')}` : undefined;
  const oldIv = rows[0].iv;
  const iv = Buffer.alloc(16);
  crypto.randomFillSync(iv);
  logger.debug(`oldPubKey : ${oldPubKey}`);
  logger.debug(`newPubKey : ${newPubKey}`);
  logger.debug(`oldIv : ${oldIv === null ? 'null' : oldIv.toString('hex')}`);
  const dbIv = `0x${iv.toString('hex')}`;
  logger.debug(`iv : ${dbIv}`);
  let [res] = await sql.query(
    `UPDATE burn SET old_public_key=public_key, public_key=${newPubKey},
                     old_iv=iv, iv=${dbIv}, encryption_status='in-progress',
                     device_name = ?
     WHERE edition_id=? AND rank=?`,
    [deviceName === null ? null : deviceName.slice(0, 254), editionId, rank],
  );
  sql.checkUpdateResult(
    res,
    `set pub key ${newPubKey} to burn ${editionId}/${rank}`,
  );
  const ecdh = crypto.createECDH(ELLIPTIC_CURVE);
  ecdh.setPrivateKey(config.asset.private_key_hex, 'hex');
  const secret = ecdh.computeSecret(newPubKey.substr(2), 'hex');
  const oldSecret = dbPubKey ? ecdh.computeSecret(dbPubKey) : undefined;
  [rows] = await sql.query(
    'SELECT rank, name FROM asset WHERE edition_id = ? AND rank in (0, ?)',
    [editionId, rank],
  );
  const newFolder = path.join(
    config.asset.folder,
    'exclusive',
    editionId.toString(),
    rank.toString(),
    newPubKey,
  );
  logger.debug(`Making folder ${newFolder}`);
  await fs.promises.mkdir(newFolder, { recursive: true });
  const tasks = rows.map(({ rank: assetRank, name }) => encryptOneFile(
    editionId,
    rank,
    assetRank === 0 ? name : `${assetRank}-${name}`,
    newPubKey,
    oldPubKey,
    secret,
    oldSecret,
    iv,
    oldIv,
  ));
  Promise.all(tasks).then(async () => {
    logger.debug(`All files encrypted for ${editionId}/${rank}/${newPubKey}`);
    [res] = await sql.query(
      `UPDATE burn SET old_public_key=NULL, encryption_status=NULL, old_iv=NULL
       WHERE edition_id=? AND rank=?`,
      [editionId, rank],
    );
    sql.checkUpdateResult(
      res,
      `Mark encryption complete for ${editionId}/${rank}/${newPubKey}`,
    );
    if (oldPubKey && oldPubKey !== newPubKey) {
      const oldFolder = path.join(
        config.asset.folder,
        'exclusive',
        editionId.toString(),
        rank.toString(),
        oldPubKey,
      );
      logger.debug(`Cleaning up folder ${oldFolder}`);
      await fs.promises.rm(oldFolder, { recursive: true, force: true });
      logger.debug(`Cleaned up folder ${oldFolder}`);
    } else {
      logger.debug(`No clean up needed for ${editionId}/${rank}/${oldPubKey}`);
    }
  });
}

async function getExclusiveContent(editionId, rank, pubKey) {
  const [rows] = await sql.query(
    `SELECT type, asset.name name, asset.rank, iv,
         burn.edition_id ed_id, mime, encryption_status, dns, size_bytes
     FROM asset, burn, edition, artwork, contract
     WHERE asset.edition_id=burn.edition_id
     AND burn.edition_id=edition.id
     AND edition.artwork_id=artwork.id
     AND artwork.contract_id=contract.id
     AND (asset.rank=0 OR asset.rank=burn.rank)
     AND burn.edition_id=?
     AND burn.rank=?
     AND public_key=${pubKey}`,
    [editionId, rank],
  );
  if (rows.length === 0) {
    throw new NotFoundError(`No burn/asset for ${editionId}/${rank}/${pubKey}`);
  }
  const exclusivecontents = rows.sort(exclusiveContentSorter)
    .map((row) => {
      const name = row.rank === 0 ? row.name : `${row.rank}-${row.name}`;
      const res = {
        url: `https://${row.dns}/exclusive/${editionId}/${rank}/${pubKey}/${name}`,
        type: row.type,
        mime: `${row.mime}`,
        status: row.encryption_status === null
          ? 'accessible' : 'encryption-in-progress',
        size: row.size_bytes,
      };
      const { name: nameNoExt } = path.parse(row.name);
      if (row.type === ASSET_TYPE.VIDEO) {
        res.thumburl = thumbnail(row.ed_id, nameNoExt, row.dns);
      }
      return res;
    });
  const iv = `0x${rows[0].iv.toString('hex')}`;
  return { iv, wbpubkey: `0x${WB_PUB_KEY_HEX}`, exclusivecontents };
}

async function generateInvoice(
  invoiceId,
  date, // To simplify testing as it is included in the rendered PDF
  transactionHash,
  work,
  rarenessCode,
  burnRank,
  totalBurns,
  price,
  currency,
  currencyMultiplier,
  eurCentPrice,
  resFolder,
  clientName,
) {
  let rareness;
  switch (rarenessCode) {
    case 'unique':
      rareness = 'Unique';
      break;
    case 'ultra-rare':
      rareness = 'Ultra-rare';
      break;
    default:
      rareness = 'Rare';
  }
  const year = date.getFullYear().toString().slice(2, 4);
  const publicInvoiceId = `MP${year}${invoiceFileName(invoiceId)}`;
  const dateStr = date.toISOString(date).slice(0, 10);
  const dueDate = new Date(date);
  dueDate.setDate(dueDate.getDate() + 30);
  const dueDateStr = dueDate.toISOString(dueDate).slice(0, 10);
  const templateFile = path.join('resources', resFolder, 'invoice.html');
  const outFolder = path.join(config.asset.folder, 'invoices', resFolder);
  await fs.promises.mkdir(outFolder, { recursive: true });
  const destFile = path.join(outFolder, `${invoiceFileName(invoiceId)}.pdf`);
  const child = spawn('wkhtmltopdf', ['-', destFile.toString()]);
  const p = toReadable(price, currencyMultiplier);
  const priceStr = `${p}  ${currency}`;
  let source = await fs.promises.readFile(templateFile, { encoding: 'utf8' });
  source = source.replaceAll('__INVOICE__', publicInvoiceId);
  source = source.replaceAll('__DATE__', dateStr);
  source = source.replaceAll('__DUE_DATE__', dueDateStr);
  source = source.replaceAll('__TRANSACTION__', transactionHash);
  source = source.replaceAll('__WORKNAME__', work);
  source = source.replaceAll('__EDITION__', rareness);
  source = source.replaceAll('__RANK__', burnRank);
  source = source.replaceAll('__TOTAL__', totalBurns);
  source = source.replaceAll('__PRIX__', priceStr);
  source = source.replaceAll('__PRIXTTC__', eurCentPrice / 100);
  const vatCent = Math.floor((eurCentPrice * VAT_RATE) / (1 + VAT_RATE));
  const vat = vatCent / 100;
  const untaxedPrice = (eurCentPrice - vatCent) / 100;
  source = source.replaceAll('__TVA__', vat);
  source = source.replaceAll('__PRIXHT__', untaxedPrice);
  source = source.replaceAll('__CLIENT__', clientName);
  source = source.replaceAll('__CLIENT_ADDRESS__', '');
  source = source.replaceAll('__CLIENT_COUNTRY__', '');
  child.stdin.write(source);
  child.stdin.end();
  await new Promise((res, rej) => {
    child.on('close', (code) => {
      if (code !== 0) {
        logger.error(`Problem running wkhtmltopdf (${code}) : ${child.stderr}`);
        rej(new Error(`Error generating invoice ${destFile}`));
      }
      logger.debug('wkhtmltopdf completed');
      res();
    });
  });
}

async function getAdminAsset(editionId) {
  const [rows] = await sql.query(
    `SELECT type, asset.name name, asset.rank,
         edition_id, mime, size_bytes
     FROM asset
     WHERE asset.edition_id=?`,
    [editionId],
  );
  const assets = rows.map((r) => {
    const { name } = path.parse(r.name);
    const res = {
      name,
      mimetype: r.mime,
      type: r.type,
      size: r.size_bytes,
    };
    if (r.rank === 0) {
      res.thumburl = thumbnail(editionId, name, r.dns);
    } else {
      res.rank = r.rank;
    }
    if (r.type === ASSET_TYPE.VIDEO) {
      res.trailerurl = trailer(editionId, name, r.dns);
    }
    return res;
  });
  return assets;
}

export default {
  ASSET_TYPE,
  thumbnail,
  trailer,
  invoice,
  setAsset,
  deleteAsset,
  getExclusiveContent,
  exclusiveContentSorter,
  changeBurnDevice,
  generateInvoice,
  deleteBurnImgAndAsset,
  getAdminAsset,
  EncryptionInProgressError,
  TooManyMainAssetError,
};
