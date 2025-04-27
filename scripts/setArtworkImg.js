import fs from 'fs';
import path from 'path';

import logger from '../utils/logger.js';
import { scriptEnd } from '../utils/script.js';

import imgSvc from '../services/ImgService.js';

function help() {
  process.stdout.write('node scripts/setArtworkImg.js id folder\n');
  scriptEnd();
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
      await imgSvc.setWorkImg(artworkId, fs.createReadStream(path.join(
        dir,
        f.name,
      )));
    } else if (f.name.startsWith('list')) {
      // eslint-disable-next-line no-await-in-loop
      await imgSvc.setWorkListImg(
        artworkId,
        fs.createReadStream(path.join(dir, f.name)),
      );
    }
  }
  logger.info('Images are set.');
  scriptEnd();
})(process.argv);
