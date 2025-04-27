import logger from '../utils/logger.js';
import { scriptEnd } from '../utils/script.js';

import collectorSvc from '../services/CollectorService.js';
import assetSvc from '../services/AssetService.js';

function help() {
  process.stdout.write('node scripts/setCollectorImg.js collectorId');
  scriptEnd();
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
  scriptEnd();
})(process.argv);
