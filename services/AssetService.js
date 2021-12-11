import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { exec } from 'child_process';
import sharp from 'sharp';
import fileType from 'file-type';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import TechnicalError from '../utils/TechnicalError.js';
import NotFoundError from '../utils/NotFoundError.js';

import config from '../config.js';

class UnsupportedFormatError extends Error {}

const ASSET_TYPE = {
  DEFAULT_IMG: 'default-img',
  IMG: 'img',
  VIDEO: 'video',
  CERTIFICATE: 'certificate',
};

const IMG_FORMATS = ['svg', 'gif', 'png', 'jpg'];
const VIDEO_FORMATS = ['mp4'];
const CERTIFICATE_FORMATS = ['pdf'];

async function setCollectorImg(collectorId, fileBuffer) {
  const input = sharp(fileBuffer);
  const { ext: format } = await fileType.fromBuffer(fileBuffer);
  if (!IMG_FORMATS.includes(format)) {
    throw new UnsupportedFormatError(`${format} not supported for collector.`);
  }
  const fileName = path.join(
    config.asset.folder,
    'img/collector',
    `${collectorId}.jpg`,
  );
  logger.debug(`Resizing and converting to jpg ${fileName}`);
  await input.resize({ width: 450, height: 450 }).toFile(fileName);
}

function artworkImg(artworkId) {
  return `${config.rootURL}/img/artwork/${artworkId}.jpg`;
}

function editionImg(editionId) {
  return `${config.rootURL}/img/edition/${editionId}.jpg`;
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

async function setEditionAsset(
  editionId,
  name,
  fileStream,
  defaultAsset = false,
) {
  const mainStream = await fileType.stream(fileStream);
  const { ext: format } = mainStream.fileType;
  let type;
  if (defaultAsset) {
    if (!IMG_FORMATS.includes(format)) {
      throw new UnsupportedFormatError('Only images for default asset.');
    }
    type = ASSET_TYPE.DEFAULT_IMG;
  } else if (IMG_FORMATS.includes(format)) {
    type = ASSET_TYPE.IMG;
  } else if (VIDEO_FORMATS.includes(format)) {
    type = ASSET_TYPE.VIDEO;
  } else if (CERTIFICATE_FORMATS.includes(format)) {
    type = ASSET_TYPE.CERTIFICATE;
  } else {
    throw new UnsupportedFormatError(`${format} not supported for asset.`);
  }
  const nameWithExt = `${name}.${format}`;
  const privateDir = path.join(
    config.asset.folder,
    'private',
    editionId.toString(),
  );
  await fs.promises.mkdir(privateDir, { recursive: true });
  const tasks = [];
  if (type === ASSET_TYPE.DEFAULT_IMG) {
    const fileName = path.join(
      config.asset.folder,
      'img/edition',
      `${editionId}.jpg`,
    );
    logger.debug(`Resizing and converting to jpg ${fileName}`);
    const resizer = sharp().resize({ width: 450, height: 450 }).jpeg();
    mainStream.pipe(resizer).pipe(fs.createWriteStream(fileName));
    tasks.push(new Promise((resolve) => {
      mainStream.on('end', () => { resolve(); });
    }));
  }
  const privateFileName = path.join(privateDir, nameWithExt);
  logger.debug(`Copying file to ${privateFileName}`);
  mainStream.pipe(fs.createWriteStream(privateFileName));
  tasks.push(new Promise((resolve) => {
    mainStream.on('end', () => { resolve(); });
  }));
  await Promise.all(tasks);
  const [res] = await sql.query(
    'INSERT INTO asset (edition_id, type, name) VALUES (?, ?, ?)',
    [editionId, type, nameWithExt],
  );
  if (res.affectedRows !== 1) {
    throw new TechnicalError(`Not one ASSET inserted ${editionId}/${name}`);
  }
}

const ELLIPTIC_CURVE = 'secp256k1';

function encryptOneFile(
  burnId,
  editionId,
  fileName,
  pubKey,
  oldPubKey,
  secret,
  oldSecret,
) {
  let cmd = `openssl enc -aes256 -k ${secret.toString('hex')} -e -iter 1000 \
      -out ${config.asset.folder}/exclusive/${burnId}/${pubKey}/${fileName}`;
  if (oldSecret) {
    cmd = `openssl enc -aes256 -k ${oldSecret.toString('hex')} -d -iter 1000 \
      -in ${config.asset.folder}/exclusive/${burnId}/${oldPubKey}/${fileName} \
      | ${cmd}`;
  } else {
    cmd += ` -in ${config.asset.folder}/private/${editionId}/${fileName}`;
  }
  logger.debug(cmd.replaceAll(/-k [0-9a-fA-F]* -/g, '-k SECRET -'));
  return new Promise((resolve, reject) => {
    exec(cmd, {}, (err, stdout, stderr) => {
      if (err) {
        logger.error(err);
        logger.info(stdout);
        logger.error(stderr);
        reject(err);
      } else {
        logger.debug(`Encryption complete for ${burnId}/${fileName}`);
        resolve();
      }
    });
  });
}

/**
 *  Updates DB and launches the re-encryption with openssl
 *  @param {string} burnId starting with 0x
 *  @param {string} newPubKey provided by new device starting with 0x
 */
async function changeBurnDevice(burnId, newPubKey) {
  let [rows] = await sql.query(
    `SELECT edition_id, public_key FROM burn WHERE nft_id = ${burnId}`,
  );
  const dbPubKey = rows[0].public_key;
  const oldPubKey = dbPubKey ? `0x${dbPubKey.toString('hex')}` : undefined;
  const editionId = rows[0].edition_id;
  logger.debug(`oldPubKey : ${oldPubKey}`);
  logger.debug(`newPubKey : ${newPubKey}`);
  let [res] = await sql.query(
    `UPDATE burn SET old_public_key=public_key, public_key=${newPubKey},
     encryption_status='in-progress' WHERE nft_id=${burnId}`,
  );
  if (res.affectedRows !== 1 || res.changedRows !== 1) {
    const msg = `Problem setting pub key ${newPubKey} to burn ${burnId}`;
    logger.error(msg);
    throw new TechnicalError(msg);
  }
  const ecdh = crypto.createECDH(ELLIPTIC_CURVE);
  ecdh.setPrivateKey(config.asset.private_key_hex, 'hex');
  const secret = ecdh.computeSecret(newPubKey.substr(2), 'hex');
  const oldSecret = dbPubKey ? ecdh.computeSecret(dbPubKey) : undefined;
  [rows] = await sql.query(
    'SELECT name FROM asset WHERE edition_id = ?',
    [editionId],
  );
  const newFolder = path.join(
    config.asset.folder, 'exclusive', burnId, newPubKey,
  );
  logger.debug(`Making folder ${newFolder}`);
  await fs.promises.mkdir(newFolder, { recursive: true });
  const tasks = rows.map(({ name }) => encryptOneFile(
    burnId, editionId, name, newPubKey, oldPubKey, secret, oldSecret,
  ));
  Promise.all(tasks).then(async () => {
    [res] = await sql.query(
      `UPDATE burn SET old_public_key=NULL, encryption_status=NULL
       WHERE nft_id =${burnId}`,
    );
    if (res.affectedRows !== 1 || res.changedRows !== 1) {
      const msg = `Problem marking encryption complete for burn ${burnId}`;
      logger.error(msg);
    }
  });
}

const EXTERNAL_TYPE = {};
EXTERNAL_TYPE[ASSET_TYPE.DEFAULT_IMG] = 'image';
EXTERNAL_TYPE[ASSET_TYPE.IMG] = 'image';
EXTERNAL_TYPE[ASSET_TYPE.VIDEO] = 'video';
EXTERNAL_TYPE[ASSET_TYPE.CERTIFICATE] = 'certificate';

async function getExclusiveContent(burnId, pubKey) {
  const [rows] = await sql.query(
    `SELECT type, name FROM asset, burn WHERE asset.edition_id=burn.edition_id
     AND nft_id=${burnId} AND public_key=${pubKey}`,
  );
  if (rows.length === 0) {
    throw new NotFoundError(`No burn/asset for ${burnId}/${pubKey}`);
  }
  return rows.map((row) => ({
    url: `${config.rootURL}/exclusive/${burnId}/${pubKey}/${row.name}`,
    type: `${EXTERNAL_TYPE[row.type]}`,
  }));
}

export default {
  UnsupportedFormatError,
  setCollectorImg,
  ASSET_TYPE,
  artworkImg,
  editionImg,
  curatorImg,
  artistImg,
  collectorImg,
  setEditionAsset,
  getExclusiveContent,
  changeBurnDevice,
};
