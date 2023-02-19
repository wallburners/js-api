import fs from 'fs';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import burnSvc from '../services/BurnService.js';
import imgSvc from '../services/ImgService.js';

function help() {
  process.stdout.write(
    'node scripts/setBurnImg.js editionId rank[-rank] [image]',
  );
  sql.end();
  web3.end();
}

(async (argv) => {
  if (argv.length < 4 || argv.length > 5) {
    help();
    return;
  }

  const [,, editionId, rankSpec, image] = argv;
  const rankArray = rankSpec.split('-');
  const [firstRank] = rankArray;
  let lastRank;
  if (rankArray.length === 1) {
    lastRank = firstRank;
  } else if (rankArray.length === 2) {
    [, lastRank] = rankArray;
  } else {
    help();
    return;
  }
  const work = await burnSvc.getBurnInfo(editionId, firstRank);
  for (let rank = firstRank; rank <= lastRank; rank++) {
    if (image) {
      logger.info(`Setting image for ${work.name}/${editionId}/${rank}`);
      // eslint-disable-next-line no-await-in-loop
      await burnSvc.setBurnImg(editionId, rank, fs.createReadStream(image));
    } else {
      logger.info(`Buildind image for ${work.name}/${editionId}/${rank}`);
      // eslint-disable-next-line no-await-in-loop
      await imgSvc.buildBurnImg(
        editionId,
        rank,
        work.editions[0].rarenesscode,
        work.dns,
      );
    }
  }
  logger.info('Done');
  sql.end();
  web3.end();
})(process.argv);
