import path from 'path';
import fs from 'fs';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';
import editionSvc from '../services/EditionService.js';
import assetSvc from '../services/AssetService.js';

function help() {
  process.stdout.write('node scripts/createEdition.js artworkId desc_fr desc_en defaultImgFile [imgFile|videoFile,trailerFile]*');
  sql.end();
  web3.end();
}

async function uploadFile(
  editionId,
  fileName,
  defaultAsset,
  trailerFileName,
) {
  const nameWithExt = path.basename(fileName);
  const ext = path.extname(nameWithExt);
  const name = nameWithExt.slice(0, -ext.length);
  logger.debug(`${nameWithExt} = ${name} + ${ext}`);
  await assetSvc.setAsset(
    editionId,
    name,
    fs.createReadStream(fileName),
    undefined,
    trailerFileName ? fs.createReadStream(trailerFileName) : undefined,
    undefined,
    defaultAsset,
  );
}

(async (argv) => {
  if (argv.length < 6) {
    help();
    return;
  }

  const editionId = await editionSvc.createEdition({
    artworkId: parseInt(argv[2], 10),
    description: { fr: argv[3], en: argv[4] },
  });
  logger.info(`Successfully created edition ${editionId}`);
  logger.info('Setting images.');
  await uploadFile(editionId, argv[5], true);
  await Promise.all(argv.slice(6).map((file) => {
    const oneOrTwoFiles = file.split(',');
    if (oneOrTwoFiles.length === 1) {
      return uploadFile(editionId, file, false);
    }
    if (oneOrTwoFiles.length !== 2) {
      logger.error(`Not 2 files in ${oneOrTwoFiles}. Using first 2.`);
    }
    return uploadFile(editionId, oneOrTwoFiles[0], false, oneOrTwoFiles[1]);
  }));

  logger.info('Edition created.');
  sql.end();
  web3.end();
})(process.argv);
