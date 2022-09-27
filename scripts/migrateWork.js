import sharp from 'sharp';
import path from 'node:path';
import fs from 'node:fs';

import sql from '../utils/db.js';
import logger from '../utils/logger.js';

import config from '../config.js';

(async () => {
  const imgFolder = path.join(config.asset.folder, 'img', 'artwork');
  const [rows] = await sql.query(
    'SELECT id FROM artwork',
  );
  for (let i = 0; i < rows.length; i++) {
    const { id: workId } = rows[i];
    const srcFileName = path.join(imgFolder, `${workId}.jpg`);
    const destFileName = path.join(imgFolder, `${workId}.webp`);
    if (!fs.existsSync(srcFileName)) {
      logger.error(`${srcFileName} does not exist. IGNORING.`);
    } else {
      logger.debug(`${srcFileName} --convert--> ${destFileName}`);
      // eslint-disable-next-line no-await-in-loop
      await sharp(srcFileName).webp().toFile(destFileName);
      logger.debug(`${srcFileName} --convert--> ${destFileName} : DONE.`);
    }
  }
  sql.end();
})(process.argv);
