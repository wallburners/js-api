import logger from '../utils/logger.js';
import { scriptEnd } from '../utils/script.js';

import purgeBurnSvc from '../services/PurgeBurnService.js';

function help() {
  process.stdout.write('node scripts/purgeEdition.js editionId [keepOnSale]');
  scriptEnd();
}

(async (argv) => {
  if (argv.length < 3 || argv.length > 4) {
    help();
    return;
  }

  const editionId = parseInt(argv[2], 10);
  const keepOnSale = parseInt(argv[3] ?? '0', 10);
  logger.info(`Purging unsold burns for edition ${editionId}`);
  await purgeBurnSvc.purgeUnsold(
    editionId,
    keepOnSale,
    purgeBurnSvc.MODE.STOP_SALE,
  );

  logger.info('Purge complete.');
  scriptEnd();
})(process.argv);
