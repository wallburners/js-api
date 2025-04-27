import sharp from 'sharp';
import path from 'node:path';
import fs from 'node:fs';

import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import { scriptEnd } from '../utils/script.js';

import config from '../config.js';

const imgFolder = path.join(config.asset.folder, 'img', 'artwork');

async function toWebp(baseFileName) {
  const srcFileName = path.join(imgFolder, `${baseFileName}.jpg`);
  const destFileName = path.join(imgFolder, `${baseFileName}.webp`);
  if (!fs.existsSync(srcFileName)) {
    logger.error(`${srcFileName} does not exist. IGNORING.`);
  } else {
    logger.debug(`${srcFileName} --convert--> ${destFileName}`);
    // eslint-disable-next-line no-await-in-loop
    await sharp(srcFileName).webp().toFile(destFileName);
    logger.debug(`${srcFileName} --convert--> ${destFileName} : DONE.`);
  }
}

(async () => {
  const [rows] = await sql.query(
    'SELECT id FROM artwork',
  );
  for (let i = 0; i < rows.length; i++) {
    const { id } = rows[i];
    // eslint-disable-next-line no-await-in-loop
    await toWebp(id.toString());
    // eslint-disable-next-line no-await-in-loop
    await toWebp(`${id}-list`);
  }
  scriptEnd();
})(process.argv);
