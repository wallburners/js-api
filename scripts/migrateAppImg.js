import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import { scriptEnd } from '../utils/script.js';

import config from '../config.js';

(async () => {
  const privFolder = path.join(config.asset.folder, 'private');
  const destFolder = path.join(config.asset.folder, 'img', 'edition');
  const [rows] = await sql.query(
    'SELECT edition_id, name FROM asset WHERE type="default-img"',
  );
  for (let i = 0; i < rows.length; i++) {
    const { name, edition_id: editionId } = rows[i];
    const srcFileName = path.join(privFolder, editionId.toString(), name);
    const destFileName = path.join(destFolder, `${editionId}-app.jpg`);
    logger.debug(`${srcFileName} --resize--> ${destFileName}`);
    const resizer = sharp().resize({ width: 150 }).jpeg();
    const writeStream = fs.createWriteStream(destFileName);
    const readStream = fs.createReadStream(srcFileName);
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => {
      writeStream.on('finish', () => { resolve(); });
      readStream.pipe(resizer).pipe(writeStream);
    });
    logger.debug(`${srcFileName} --resize--> ${destFileName} : DONE.`);
  }
  scriptEnd();
})(process.argv);
