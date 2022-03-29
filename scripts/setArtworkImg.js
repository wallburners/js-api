import fs from 'fs';
import path from 'path';

import sql from '../utils/db.js';
import web3 from '../utils/web3.js';
import logger from '../utils/logger.js';

import assetSvc from '../services/AssetService.js';

function help() {
  process.stdout.write('node scripts/setArtworkImg.js id folder\n');
  sql.end();
  web3.end();
}

(async (argv) => {
  if (argv.length !== 4) {
    help();
    return;
  }

  const artworkId = parseInt(argv[2], 10);
  const dir = argv[3];
  logger.info(`Setting images for ${artworkId}.`);
  const dirList = fs.readdirSync(dir, { withFileTypes: true });
  for (let i = 0; i < dirList.length; i++) {
    const f = dirList[i];
    if (f.name.startsWith('banner')) {
      // eslint-disable-next-line no-await-in-loop
      await assetSvc.setArtworkImg(artworkId, fs.createReadStream(path.join(
        dir,
        f.name,
      )));
    } else if (f.name.startsWith('list')) {
      // eslint-disable-next-line no-await-in-loop
      await assetSvc.setShortArtworkImg(
        artworkId,
        fs.createReadStream(path.join(dir, f.name)),
      );
    }
  }
  logger.info('Images are set.');
  sql.end();
  web3.end();
})(process.argv);
