import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import stream from 'stream/promises';

import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import { scriptEnd } from '../utils/script.js';

import config from '../config.js';

/**
  * Migration 2.13 -> 2.14
  */
(async () => {
  async function jpg2webp(srcFileName, destFileName) {
    if (fs.existsSync(srcFileName)) {
      logger.debug(`${srcFileName} --jpg2webp--> ${destFileName}`);
      const writeStream = fs.createWriteStream(destFileName);
      const readStream = fs.createReadStream(srcFileName);
      await stream.pipeline(readStream, sharp().webp(), writeStream);
      logger.debug(`${srcFileName} --jpg2webp--> ${destFileName} : DONE.`);
    } else {
      logger.debug(`No ${srcFileName} to convert`);
    }
  }

  const imgFolder = path.join(config.asset.folder, 'img', 'edition');
  const [rows] = await sql.query(
    'SELECT edition_id, name FROM asset WHERE type!="certificate"',
  );
  let prevEditionId;
  for (let i = 0; i < rows.length; i++) {
    const { name, edition_id: editionId } = rows[i];
    const { name: nameNoExt } = path.parse(name);
    if (prevEditionId !== editionId) {
      // eslint-disable-next-line no-await-in-loop
      await jpg2webp(
        path.join(imgFolder, `${editionId}-app.jpg`),
        path.join(imgFolder, `${editionId}-app.webp`),
      );
      prevEditionId = editionId;
    }
    const baseName = `${editionId}-${nameNoExt}`;
    const srcFileName = path.join(imgFolder, `${baseName}.jpg`);
    const destFileName = path.join(imgFolder, `${baseName}.webp`);
    // eslint-disable-next-line no-await-in-loop
    await jpg2webp(srcFileName, destFileName);
  }
  scriptEnd();
})(process.argv);
