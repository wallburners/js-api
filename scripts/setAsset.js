import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import editionSvc from '../services/EditionService.js';

import setEditionAsset from './metaFolderUtil.js';

function help() {
  process.stdout.write('node scripts/setAsset.js editionId folder [price]');
  sql.end();
  web3.end();
}

(async (argv) => {
  if (argv.length !== 4 && argv.length !== 5) {
    help();
    return;
  }

  const [,, editionId, dir, price] = argv;
  const workInfo = await editionSvc.getEditionInfo(editionId, null);
  logger.info(`Setting images for edition ${editionId} (${workInfo.name}).`);
  await setEditionAsset(editionId, dir, price);
  sql.end();
  web3.end();
})(process.argv);
