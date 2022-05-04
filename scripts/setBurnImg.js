import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import burnSvc from '../services/BurnService.js';
import assetSvc from '../services/AssetService.js';

function help() {
  process.stdout.write('node scripts/setBurnImg.js editionId rank[-rank]');
  sql.end();
  web3.end();
}

(async (argv) => {
  if (argv.length !== 4) {
    help();
    return;
  }

  const [,, editionId, rankSpec] = argv;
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
    logger.info(`Buildind image for ${work.name}/${editionId}/${rank}`);
    // eslint-disable-next-line no-await-in-loop
    await assetSvc.buildBurnImg(
      editionId,
      rank,
      work.editions[0].rarenesscode,
      work.dns,
    );
  }
  logger.info('Done');
  sql.end();
  web3.end();
})(process.argv);
