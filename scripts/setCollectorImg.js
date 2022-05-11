import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import collectorSvc from '../services/CollectorService.js';
import assetSvc from '../services/AssetService.js';

function help() {
  process.stdout.write('node scripts/setCollectorImg.js collectorId');
  sql.end();
  web3.end();
}

(async (argv) => {
  if (argv.length !== 3) {
    help();
    return;
  }

  const [,, collectorId] = argv;
  const collector = await collectorSvc.getCollectorById(collectorId);
  logger.info(`Buildind image for ${collector.id}/${collector.ethAddr}`);
  await assetSvc.buildDefaultCollectorImg(
    collectorId,
    collector.ethAddr,
    collector.dns,
  );
  logger.info('Done');
  sql.end();
  web3.end();
})(process.argv);
