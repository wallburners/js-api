import fs from 'fs';
import path from 'path';

import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import { scriptEnd } from '../utils/script.js';

import config from '../config.js';

(async () => {
  const imgFolder = path.join(config.asset.folder, 'img', 'edition');
  const [rows] = await sql.query(
    'SELECT edition_id, name FROM asset WHERE type="default-img"',
  );
  for (let i = 0; i < rows.length; i++) {
    const { name, edition_id: editionId } = rows[i];
    const [nameNoExt] = name.split('.');
    const srcFileName = path.join(imgFolder, `${editionId}.jpg`);
    const destFileName = path.join(imgFolder, `${editionId}-${nameNoExt}.jpg`);
    logger.debug(`${srcFileName} --copy--> ${destFileName}`);
    fs.copyFileSync(srcFileName, destFileName);
    logger.debug(`${srcFileName} --copy--> ${destFileName} : DONE.`);
  }
  scriptEnd();
})(process.argv);
