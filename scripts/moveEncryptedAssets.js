import fs from 'fs';
import path from 'path';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import config from '../config.js';

import Burn from '../models/Burn.js';

(async () => {
  const exclFolder = path.join(config.asset.folder, 'exclusive');
  const dirList = fs.readdirSync(exclFolder).filter((f) => f.startsWith('0x'));
  for (let i = 0; i < dirList.length; i++) {
    const burnId = dirList[i];
    const { editionId, rank } = Burn.fromBurnId(burnId);
    const oldPath = path.join(exclFolder, burnId);
    const newPath = path.join(
      exclFolder,
      editionId.toString(),
      rank.toString(),
    );
    if (fs.existsSync(newPath)) {
      logger.info(`mv ${oldPath} ${newPath} impossible - dest file exists`);
    } else {
      logger.info(`About to mv ${oldPath} ${newPath}`);
      fs.mkdirSync(path.join(exclFolder, editionId.toString()));
      fs.renameSync(oldPath, newPath);
      logger.info(`mv ${oldPath} ${newPath} done`);
    }
  }
  web3.end();
  sql.end();
})(process.argv);
