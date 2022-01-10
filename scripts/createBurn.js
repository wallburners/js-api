import path from 'path';
import fs from 'fs';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';
import burnSvc from '../services/BurnService.js';
import assetSvc from '../services/AssetService.js';

function help() {
  process.stdout.write('node scripts/createBurn.js editionId [pdfFile]');
}

async function uploadCertificate(editionId, rank, fileName) {
  const nameWithExt = path.basename(fileName);
  const ext = path.extname(nameWithExt);
  const name = nameWithExt.slice(0, -ext.length);
  logger.debug(`${nameWithExt} = ${name} + ${ext}`);
  await assetSvc.setAsset(
    editionId,
    name,
    fs.createReadStream(fileName),
    false,
    undefined,
    rank,
  );
}

(async (argv) => {
  if (argv.length < 3) {
    help();
    sql.end();
    return;
  }

  const editionId = parseInt(argv[2], 10);
  const rank = await burnSvc.createBurn(editionId);
  logger.info(`Successfully created burn ${editionId}/${rank}`);
  if (argv[3]) {
    await uploadCertificate(editionId, rank, argv[3]);
  }
  logger.info('Burn created.');
  sql.end();
  web3.currentProvider.disconnect();
})(process.argv);
