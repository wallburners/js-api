const path = require('path');
const fs = require('fs');
const sharp = require('sharp');
const fileType = require('file-type');

const logger = require('../utils/logger');
const sql = require('../utils/db');
const TechnicalError = require('../utils/TechnicalError');

const config = require('../config');

class UnsupportedFormatError extends Error {}
module.exports.UnsupportedFormatError = UnsupportedFormatError;

const ASSET_TYPE = {
  DEFAULT_IMG: 'default-img',
  IMG: 'img',
  VIDEO: 'video',
  CERTIFICATE: 'certificate',
};
module.exports.ASSET_TYPE = ASSET_TYPE;

const IMG_FORMATS = ['svg', 'gif', 'png', 'jpg'];
const VIDEO_FORMATS = ['mp4'];
const CERTIFICATE_FORMATS = ['pdf'];
const ASSET_FORMATS = IMG_FORMATS.concat(VIDEO_FORMATS, CERTIFICATE_FORMATS);

module.exports.setCollectorImg = async function setCollectorImg(
  collectorId,
  fileBuffer,
) {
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
};

module.exports.collectorImg = function collectorImg(collectorId) {
  return `${config.rootURL}/img/collector/${collectorId}.jpg`;
};

module.exports.setBurnAsset = async function setBurnAsset(
  editionId,
  type,
  name,
  fileStream,
) {
  const mainStream = await fileType.stream(fileStream);
  const { ext: format } = mainStream.fileType;
  if (!ASSET_FORMATS.includes(format)) {
    throw new UnsupportedFormatError(`${format} not supported for asset.`);
  }
  if (!Object.values(ASSET_TYPE).includes(type)) {
    throw new TechnicalError(`Invalid asset type: ${type}`);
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
};
