import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import sharp from 'sharp';
import fileType from 'file-type';
import { pipeline } from 'stream/promises';
import { spawn } from 'child_process';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import LN from '../utils/LanguageNegotiator.js';
import TechnicalError from '../utils/TechnicalError.js';
import NotFoundError from '../utils/NotFoundError.js';
import cleanPlatform from '../utils/cleanPlatform.js';

import Rareness from '../models/Rareness.js';

import contractSvc from './ContractService.js';

import config from '../config.js';

class UnsupportedFormatError extends Error {}

const VAT_RATE = 0.2;

const ASSET_TYPE = {
  DEFAULT_IMG: 'default-img',
  IMG: 'img',
  VIDEO: 'video',
  CERTIFICATE: 'certificate',
};

const IMG_FORMATS = ['svg', 'gif', 'png', 'jpg'];
const VIDEO_FORMATS = ['mp4'];
const CERTIFICATE_FORMATS = ['pdf'];

const ELLIPTIC_CURVE = 'prime256v1';
const ALGORITHM = 'aes-256-cbc';

const WB_PUB_KEY_HEX = crypto.createECDH(ELLIPTIC_CURVE).setPrivateKey(
  config.asset.private_key_hex,
  'hex',
).getPublicKey('hex');

async function buildDefaultCollectorImg(collectorId, ethAddr, dns) {
  const logo = path.join('resources', cleanPlatform(dns), 'avatar-logo.png');
  const background = `#${ethAddr.slice(-6)}`;
  logger.debug(`Default avatar for ${collectorId} : ${background}`);
  const fileName = path.join(
    config.asset.folder,
    'img',
    'collector',
    `${collectorId}.jpg`,
  );
  await sharp(logo).flatten({ background }).jpeg().toFile(fileName);
  logger.debug('Avatar generated. \\o/');
}

async function burnOverlay(baseBurnFile, burnFile, dns, rank, rarenessCode) {
  logger.debug(`Creating burn image ${burnFile} from ${baseBurnFile}`);
  const { width, height } = await sharp(baseBurnFile).metadata();
  let rarenessText = '';
  if (rarenessCode) {
    const enRareness = new LN('en', dns).bestForKey('rarenesslabel');
    rarenessText = ` - ${enRareness[rarenessCode]}`;
  }
  const burnNo = await sharp(Buffer.from(`
    <svg width="210" height="48">
      <text y="30" x="24" font-size="24" font-weight="bold" fill="#ff8a00">
        #${rank.toString().padStart(3, '0')}${rarenessText}
      </text>
    </svg>`)).png().toBuffer();
  const wallburners = await sharp(Buffer.from(`
    <svg width="190" height="48">
      <text y="30" font-size="24" font-weight="bold" fill="#fff">
        ${cleanPlatform(dns)}
      </text>
    </svg>`)).png().toBuffer();
  const background = '#000000';
  let proc = sharp(baseBurnFile);
  if (height > width) {
    proc = proc.extract({
      top: 48,
      left: 0,
      width,
      height: height - 48,
    });
  }
  proc = proc.extend({ top: 48, background });
  proc = proc.composite([
    { input: burnNo, gravity: 'northwest' },
    { input: wallburners, gravity: 'northeast' },
  ]).jpeg();
  await proc.toFile(burnFile);
}

async function buildBurnImg(editionId, rank, rarenessCode, dns) {
  let baseBurnFile = path.join(
    config.asset.folder,
    'img',
    'burn',
    `${editionId}.jpg`,
  );
  if (!fs.existsSync(baseBurnFile)) {
    baseBurnFile = path.join(
      config.asset.folder,
      'img',
      'edition',
      `${editionId}.jpg`,
    );
    if (!fs.existsSync(baseBurnFile)) {
      logger.info(`No base image for burn ${editionId}/${rank} - not building`);
      return;
    }
  }
  const burnFolder = path.join(
    config.asset.folder,
    'img',
    'burn',
    `${editionId}`,
  );
  await fs.promises.mkdir(burnFolder, { recursive: true });
  const burnFile = path.join(burnFolder, `${rank}.jpg`);
  await burnOverlay(baseBurnFile, burnFile, dns, rank, rarenessCode);
  logger.debug(`Image for burn ${editionId}/${rank} generated. \\o/`);
}

async function buildUnrevealedBurnImg(workId, workRank, dns) {
  let baseUnrevealedBurnFile = path.join(
    config.asset.folder,
    'img',
    'unrevealedburn',
    `${workId}.jpg`,
  );
  if (!fs.existsSync(baseUnrevealedBurnFile)) {
    baseUnrevealedBurnFile = path.join(
      config.asset.folder,
      'img',
      'artwork',
      `${workId}-list.jpg`,
    );
    if (!fs.existsSync(baseUnrevealedBurnFile)) {
      logger.info(
        `No base image for unrevealed burn ${workId}/${workRank} => no build`,
      );
      return;
    }
  }
  const unrevealedBurnFolder = path.join(
    config.asset.folder,
    'img',
    'unrevealedburn',
    `${workId}`,
  );
  await fs.promises.mkdir(unrevealedBurnFolder, { recursive: true });
  const unrevealedBurnFile = path.join(unrevealedBurnFolder, `${workRank}.jpg`);
  await burnOverlay(
    baseUnrevealedBurnFile,
    unrevealedBurnFile,
    dns,
    workRank,
  );
  logger.debug(
    `Image for unrevealed burn ${workId}/${workRank} generated. \\o/`,
  );
}

async function deleteAssetAndFile(editionId, rank, name) {
  logger.debug(`Deleting asset ${editionId}/${rank}/${name}`);
  const file = path.join(
    config.asset.folder,
    'private',
    editionId,
    `${rank}-${name}`,
  );
  await fs.promises.rm(file, { force: true });
  const [res] = await sql.query(
    'DELETE FROM asset WHERE edition_id=? AND rank=? AND name=?',
    [editionId, rank, name],
  );
  sql.checkDelete(res, `Delete asset ${editionId}/${rank}/${name}`);
}

async function deleteBurnImgAndAsset(editionId, rank) {
  const burnFile = path.join(
    config.asset.folder,
    'img',
    'burn',
    `${editionId}`,
    `${rank}.jpg`,
  );
  logger.debug(`Deleting ${burnFile}`);
  await fs.promises.rm(burnFile, { force: true });
  const query = 'SELECT name FROM asset WHERE edition_id=? AND rank=?';
  const [rows] = await sql.query(query, [editionId, rank]);
  await Promise.all(rows.map(
    (row) => deleteAssetAndFile(editionId, rank, row.name),
  ));
  logger.info(`Cleaned up assets for ${editionId}/${rank}`);
}

async function setAuthorityImg(authId, folder, fileBuffer) {
  const input = sharp(fileBuffer);
  const { ext: format } = await fileType.fromBuffer(fileBuffer);
  if (!IMG_FORMATS.includes(format)) {
    throw new UnsupportedFormatError(`${format} not supported for ${folder}.`);
  }
  const authorityFolder = path.join(config.asset.folder, 'img', folder);
  await fs.promises.mkdir(authorityFolder, { recursive: true });
  const fileName = path.join(authorityFolder, `${authId}.jpg`);
  logger.debug(`Resizing and converting to jpg ${fileName}`);
  await input.resize({ width: 450, height: 450 }).toFile(fileName);
}

async function setArtistImg(artistId, fileBuffer) {
  await setAuthorityImg(artistId, 'artist', fileBuffer);
}

async function setCuratorImg(curatorId, fileBuffer) {
  await setAuthorityImg(curatorId, 'curator', fileBuffer);
}

async function setCollectorImg(collectorId, fileBuffer) {
  await setAuthorityImg(collectorId, 'collector', fileBuffer);
}

async function setTagImg(tag, fileStream) {
  const mainStream = await fileType.stream(fileStream);
  const { ext: format } = mainStream.fileType;
  if (!IMG_FORMATS.includes(format)) {
    throw new UnsupportedFormatError(`${format} not supported for tag.`);
  }
  const folder = path.join(config.asset.folder, 'img', 'tag');
  await fs.promises.mkdir(folder, { recursive: true });
  const fileName = path.join(folder, `${tag}.jpg`);
  logger.debug(`Resizing and converting to jpg ${fileName}`);
  const resizer = sharp().resize({ width: 1000 })
    .jpeg();
  await new Promise((resolve) => {
    const writeStream = fs.createWriteStream(fileName);
    writeStream.on('finish', () => { resolve(); });
    mainStream.pipe(resizer).pipe(writeStream);
  });
  logger.debug(`Added ${fileName} for tag ${tag}`);
}

function artworkImg(artworkId, dns) {
  return `https://${dns}/img/artwork/${artworkId}.jpg`;
}

function shortArtworkImg(artworkId, dns) {
  return `https://${dns}/img/artwork/${artworkId}-list.jpg`;
}

function editionImg(editionId, dns) {
  return `https://${dns}/img/edition/${editionId}.jpg`;
}

function editionImgForApp(editionId, dns) {
  return `https://${dns}/img/edition/${editionId}-app.jpg`;
}

function burnImg(editionId, rank, dns) {
  return `https://${dns}/img/burn/${editionId}/${rank}.jpg`;
}

function unrevealedBurnImg(workId, workRank, dns) {
  return `https://${dns}/img/unrevealedburn/${workId}/${workRank}.jpg`;
}

function thumbnail(editionId, nameNoExt, dns) {
  return `https://${dns}/img/edition/${editionId}-${encodeURIComponent(nameNoExt)}.jpg`;
}

function trailer(editionId, nameNoExt, dns) {
  return `https://${dns}/img/edition/${editionId}-${encodeURIComponent(nameNoExt)}-trailer.mp4`;
}

function curatorImg(curatorId) {
  return `${config.rootURL}/img/curator/${curatorId}.jpg`;
}

function artistImg(artistId) {
  return `${config.rootURL}/img/artist/${artistId}.jpg`;
}

function collectorImg(collectorId) {
  return `${config.rootURL}/img/collector/${collectorId}.jpg`;
}

function tagImg(tag) {
  return `${config.rootURL}/img/tag/${encodeURIComponent(tag)}.jpg`;
}

function invoice(transactionHash, dns) {
  return `https://${dns}/invoices/${transactionHash}.pdf`;
}

function resizeImgTask(stream, noExtFileName, dns) {
  const fileName = path.join(
    config.asset.folder,
    'img',
    'edition',
    `${noExtFileName}.jpg`,
  );
  logger.debug(`Resizing, marking (${dns}) and converting to jpg ${fileName}`);
  const resizer = sharp().resize({ width: 600 }).composite([{
    input: `resources/${cleanPlatform(dns)}/low-res-extract.png`,
    gravity: 'south',
  }]).jpeg();
  return new Promise((resolve) => {
    const writeStream = fs.createWriteStream(fileName);
    writeStream.on('finish', () => { resolve(); });
    stream.pipe(resizer).pipe(writeStream);
  });
}

function resizeImgForAppTask(stream, noExtFileName) {
  const fileName = path.join(
    config.asset.folder,
    'img',
    'edition',
    `${noExtFileName}-app.jpg`,
  );
  logger.debug(`Resizing (very low res) and converting to jpg ${fileName}`);
  const resizer = sharp().resize({ width: 150 }).jpeg();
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
    `${editionId}-${name}.jpg`,
  );
  logger.debug(`Marking and converting to jpg ${fileName}`);
  const marker = sharp().composite([{
    input: 'resources/play.png',
    gravity: 'center',
  }]).jpeg();
  return new Promise((resolve) => {
    const writeStream = fs.createWriteStream(fileName);
    writeStream.on('finish', () => { resolve(); });
    stream.pipe(marker).pipe(writeStream);
  });
}

async function resizeAndSetImg(type, fileStream, width, fileName) {
  const mainStream = await fileType.stream(fileStream);
  const { ext: format } = mainStream.fileType;
  if (!IMG_FORMATS.includes(format)) {
    throw new UnsupportedFormatError(`Only images for ${type}.`);
  }
  logger.debug(`Resizing and converting to jpg ${fileName}`);
  const resizer = sharp().resize({ width }).jpeg();
  await new Promise((resolve) => {
    const writeStream = fs.createWriteStream(fileName);
    writeStream.on('finish', () => { resolve(); });
    mainStream.pipe(resizer).pipe(writeStream);
  });
}

async function getDNSByEdition(editionId) {
  const { dns } = await contractSvc.getContractByEdition(editionId);
  return dns;
}

async function buildAllBurnImg(editionId, dns) {
  const [rows] = await sql.query(
    'SELECT rank FROM burn WHERE edition_id=?',
    [editionId],
  );
  const rarenessCode = (new Rareness(rows.length)).rarenesscode;
  const tasks = rows.map(
    (row) => buildBurnImg(editionId, row.rank, rarenessCode, dns),
  );
  await Promise.all(tasks);
}

async function buildAllUnrevealedBurnImg(workId) {
  const [rows] = await sql.query(
    `SELECT artwork_rank, dns
     FROM pending_burn, contract
     WHERE contract.id = contract_id
     AND artwork_id=?  `,
    [workId],
  );
  const tasks = rows.map(
    (row) => buildUnrevealedBurnImg(workId, row.artwork_rank, row.dns),
  );
  await Promise.all(tasks);
}

async function setArtImg(artworkId, fileStream, width, name) {
  const fileName = path.join(
    config.asset.folder,
    'img',
    'artwork',
    `${name}.jpg`,
  );
  await resizeAndSetImg('artwork', fileStream, width, fileName);
  logger.debug(`Added ${fileName} for artwork ${artworkId}`);
}

async function setShortArtworkImg(artworkId, fileStream) {
  await setArtImg(artworkId, fileStream, 400, `${artworkId}-list`);
  await buildAllUnrevealedBurnImg(artworkId);
}

async function setArtworkImg(artworkId, fileStream) {
  await setArtImg(artworkId, fileStream, 1200, `${artworkId}`);
}

async function setBaseImg(type, id, fileStream) {
  const burnFolder = path.join(config.asset.folder, 'img', type);
  await fs.promises.mkdir(burnFolder, { recursive: true });
  const fileName = path.join(burnFolder, `${id}.jpg`);
  await resizeAndSetImg(`base ${type}`, fileStream, 600, fileName);
  return fileName;
}

async function buildImgForNewBurn(editionId, rank, dns) {
  const rarenessCode = (new Rareness(rank)).rarenesscode;
  const previousRarenessCode = (new Rareness(rank - 1)).rarenesscode;
  if (previousRarenessCode === rarenessCode) {
    await buildBurnImg(editionId, rank, rarenessCode, dns);
  } else {
    await buildAllBurnImg(editionId, dns);
  }
}

async function buildImgForNewUnrevealedBurn(workId, workRank) {
  // Rank is not shown, no need to recompute them when rareness change.
  const { dns } = await contractSvc.getContractByArtwork(workId);
  await buildUnrevealedBurnImg(workId, workRank, dns);
}

// This is the base image used to build burn images if present.
// It is only resized to 600px wide here and no watermark is applied.
// When building the burn images, the domain, rareness and rank are
// overlaid on this.
async function setBaseBurnImg(editionId, fileStream) {
  const dnsPromise = getDNSByEdition(editionId);
  const fileName = await setBaseImg('burn', editionId, fileStream);
  logger.debug(`Added ${fileName} as base img for edition ${editionId} burns`);
  const dns = await dnsPromise;
  await buildAllBurnImg(editionId, dns);
}

async function setBaseUnrevealedBurnImg(workId, fileStream) {
  const fileName = await setBaseImg('unrevealedburn', workId, fileStream);
  logger.debug(`${fileName} is base img for work ${workId} unrevealed burns`);
  await buildAllUnrevealedBurnImg(workId);
}

function encryptOneFile(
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
  if (config.asset.donotencrypt) {
    logger.debug(`Copy ${originalFile} to ${outFile}`);
    return pipeline(fs.createReadStream(originalFile), output);
  }
  if (oldPubKey) {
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
    return pipeline(encryptedStream, decipher, cipher, output);
  }
  logger.debug(`Encrypt ${originalFile} to ${outFile}`);
  return pipeline(fs.createReadStream(originalFile), cipher, output);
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

async function setAsset(
  editionId,
  name,
  fileStream,
  defaultAsset = false,
  trailerFileStream = null,
  rank = undefined,
  thumbnailFileStream = null,
) {
  const dns = await getDNSByEdition(editionId);
  const mainStream = await fileType.stream(fileStream);
  const { ext: format, mime } = mainStream.fileType;
  let trailerStream = null;
  if (trailerFileStream !== null) {
    trailerStream = await fileType.stream(trailerFileStream);
  }
  let thumbnailStream = null;
  if (thumbnailFileStream !== null) {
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
  if (defaultAsset) {
    if (!IMG_FORMATS.includes(format)) {
      throw new UnsupportedFormatError('Only images for default asset.');
    }
    type = ASSET_TYPE.DEFAULT_IMG;
    //  Prepares cover edition pic
    tasks.push(resizeImgTask(mainStream, editionId, dns));
    //  Prepares app home edition pic
    tasks.push(resizeImgForAppTask(mainStream, editionId));
  } else if (IMG_FORMATS.includes(format)) {
    type = ASSET_TYPE.IMG;
    //  Prepares thumbnail
    tasks.push(resizeImgTask(mainStream, `${editionId}-${name}`, dns));
  } else if (VIDEO_FORMATS.includes(format)) {
    type = ASSET_TYPE.VIDEO;
    if (trailerFileStream === null) {
      throw new UnsupportedFormatError('Video trailer must be provided');
    }
    const { ext: trailerFormat } = trailerStream.fileType;
    if (!VIDEO_FORMATS.includes(trailerFormat)) {
      throw new UnsupportedFormatError(
        `${trailerFormat} is not a valid Video trailer`,
      );
    }
    if (thumbnailFileStream === null) {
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
    `INSERT INTO asset (edition_id, type, rank, name, mime, size_bytes)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE type=VALUES(type), mime=VALUES(mime),
                             size_bytes=VALUES(size_bytes)`,
    [editionId, type, rank === undefined ? 0 : rank, nameWithExt, mime,
      assetSize],
  );
  logger.debug(`Added asset: ${type}/${name} to ${editionId}/${rank}`);
  sql.checkInsertNoDupResult(res, `insert ASSET for ${editionId}/${name}`);
  const wrapupTasks = [encryptAlreadyHosted(editionId, rank, fileName)];
  if (defaultAsset) {
    wrapupTasks.push(buildAllBurnImg(editionId, dns));
  }
  await Promise.all(wrapupTasks);
}

/**
 *  Updates DB and launches the re-encryption with openssl
 *  @param {string} editionId
 *  @param {integer} rank
 *  @param {string} newPubKey provided by new device starting with 0x
 */
async function changeBurnDevice(editionId, rank, newPubKey, deviceName) {
  let [rows] = await sql.query(
    'SELECT nft_id, public_key, iv FROM burn WHERE edition_id=? AND rank=?',
    [editionId, rank],
  );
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

const EXTERNAL_TYPE = {};
EXTERNAL_TYPE[ASSET_TYPE.DEFAULT_IMG] = 'image';
EXTERNAL_TYPE[ASSET_TYPE.IMG] = 'image';
EXTERNAL_TYPE[ASSET_TYPE.VIDEO] = 'video';
EXTERNAL_TYPE[ASSET_TYPE.CERTIFICATE] = 'certificate';

async function getExclusiveContent(editionId, rank, pubKey) {
  const [rows] = await sql.query(
    `SELECT type, asset.name name, asset.rank, iv, burn.edition_id ed_id, mime,
            encryption_status, dns, size_bytes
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
  const exclusivecontents = rows.sort((a, b) => {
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
  }).map((row) => {
    const name = row.rank === 0 ? row.name : `${row.rank}-${row.name}`;
    const res = {
      url: `https://${row.dns}/exclusive/${editionId}/${rank}/${pubKey}/${name}`,
      type: `${EXTERNAL_TYPE[row.type]}`,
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
  date,
  transactionHash,
  work,
  edition,
  burnRank,
  totalBurns,
  ethPrice,
  eurCentPrice,
  dns,
) {
  const templateFile = path.join(
    'resources',
    cleanPlatform(dns),
    'invoice.html',
  );
  const outFolder = path.join(config.asset.folder, 'invoices');
  await fs.promises.mkdir(outFolder, { recursive: true });
  const destFile = path.join(outFolder, `${transactionHash}.pdf`);
  const child = spawn('wkhtmltopdf', ['-', destFile.toString()]);
  let source = await fs.promises.readFile(templateFile, { encoding: 'utf8' });
  source = source.replaceAll('__INVOICE__', invoiceId);
  source = source.replaceAll('__DATE__', date);
  source = source.replaceAll('__TRANSACTION__', transactionHash.slice(2));
  source = source.replaceAll('__WORKNAME__', work);
  source = source.replaceAll('__EDITION__', edition);
  source = source.replaceAll('__RANK__', burnRank);
  source = source.replaceAll('__TOTAL__', totalBurns);
  source = source.replaceAll('__PRIXETH__', ethPrice);
  source = source.replaceAll('__PRIXTTC__', eurCentPrice / 100);
  const vat = Math.floor(eurCentPrice * VAT_RATE) / 100;
  const untaxedPrice = eurCentPrice / 100 - vat;
  source = source.replaceAll('__TVA__', vat);
  source = source.replaceAll('__PRIXHT__', untaxedPrice);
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

export default {
  UnsupportedFormatError,
  setCuratorImg,
  setArtistImg,
  setCollectorImg,
  buildDefaultCollectorImg,
  setTagImg,
  setBaseBurnImg,
  buildBurnImg,
  buildImgForNewBurn,
  setBaseUnrevealedBurnImg,
  buildUnrevealedBurnImg,
  buildImgForNewUnrevealedBurn,
  ASSET_TYPE,
  shortArtworkImg,
  artworkImg,
  editionImg,
  editionImgForApp,
  burnImg,
  unrevealedBurnImg,
  curatorImg,
  artistImg,
  collectorImg,
  tagImg,
  thumbnail,
  trailer,
  invoice,
  setAsset,
  setArtworkImg,
  setShortArtworkImg,
  getExclusiveContent,
  changeBurnDevice,
  generateInvoice,
  deleteBurnImgAndAsset,
};
