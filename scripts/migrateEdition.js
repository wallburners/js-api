import sharp from 'sharp';
import path from 'node:path';
import fs from 'node:fs';

import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import { scriptEnd } from '../utils/script.js';

import config from '../config.js';

(async () => {
  const imgFolder = path.join(config.asset.folder, 'img', 'edition');
  const [rows] = await sql.query(
    'SELECT id FROM edition',
  );
  for (let i = 0; i < rows.length; i++) {
    const { id: editionId } = rows[i];
    const srcFileName = path.join(imgFolder, `${editionId}.jpg`);
    const destFileName = path.join(imgFolder, `${editionId}.webp`);
    if (!fs.existsSync(srcFileName)) {
      logger.error(`${srcFileName} does not exist. IGNORING.`);
    } else {
      logger.debug(`${srcFileName} --convert--> ${destFileName}`);
      // eslint-disable-next-line no-await-in-loop
      await sharp(srcFileName).webp().toFile(destFileName);
      logger.debug(`${srcFileName} --convert--> ${destFileName} : DONE.`);
    }
  }
  scriptEnd();
})(process.argv);
