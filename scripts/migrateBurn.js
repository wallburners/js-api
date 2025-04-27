import sharp from 'sharp';
import path from 'node:path';
import fs from 'node:fs';

import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import { scriptEnd } from '../utils/script.js';

import config from '../config.js';

(async () => {
  const burnFolder = path.join(config.asset.folder, 'img', 'burn');
  const [rows] = await sql.query(
    'SELECT edition_id, rank FROM burn ORDER BY edition_id, rank',
  );
  for (let i = 0; i < rows.length; i++) {
    const { edition_id: editionId, rank } = rows[i];
    const srcFileName = path.join(burnFolder, `${editionId}`, `${rank}.jpg`);
    const destFileName = path.join(burnFolder, `${editionId}`, `${rank}.webp`);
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
