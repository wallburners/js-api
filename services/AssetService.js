const sharp = require('sharp');
const path = require('path');

const logger = require('../utils/logger');

const config = require('../config');

class UnsupportedFormatError extends Error {}
module.exports.UnsupportedFormatError = UnsupportedFormatError;

module.exports.setCollectorImg = async function setCollectorImg(
  collectorId,
  fileBuffer,
) {
  const input = sharp(fileBuffer);
  const { format } = await input.metadata();
  if (!['svg', 'gif', 'png', 'jpeg'].includes(format)) {
    throw new UnsupportedFormatError(`Format ${format} is not supported.`);
  }
  const fileName = path.join(
    config.asset.folder,
    'img/collector',
    `${collectorId}.jpg`,
  );
  logger.debug(`Resizing and converting to jpg ${fileName}`);
  await input.resize({ width: 450, height: 450 }).toFile(fileName);
};
