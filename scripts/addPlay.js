import fs from 'fs';
import sharp from 'sharp';

import logger from '../utils/logger.js';

(async (argv) => {
  const fileName = argv[2];
  const readStream = fs.createReadStream(fileName);
  const marker = sharp();
  if (argv[3] !== undefined) {
    marker.resize({ width: Number.parseInt(argv[3], 10) });
  }
  marker.composite([{
    input: 'resources/play.png',
    gravity: 'center',
  }]).jpeg();
  const writeStream = fs.createWriteStream(`play-${fileName}`);
  writeStream.on('finish', () => {
    logger.info(`Play added to ${fileName}`);
  });
  readStream.pipe(marker).pipe(writeStream);
})(process.argv);
