import path from 'path';
import fs from 'fs';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import { scriptEnd } from '../utils/script.js';

import editionSvc from '../services/EditionService.js';
import contractSvc from '../services/ContractService.js';
import imgSvc from '../services/ImgService.js';
import { setEditionAsset, descriptionFromFiles } from './metaFolderUtil.js';

function help() {
  process.stdout.write('node scripts/createEdition.js artworkId folder');
  scriptEnd();
}

async function createEdition(artworkId, dir) {
  const description = descriptionFromFiles(dir);
  const editionId = await editionSvc.createEdition({ artworkId, description });
  const contractInfo = await contractSvc.getContractByArtwork(artworkId);
  const contract = await contractInfo.smartContract();
  logger.info(`Successfully created edition ${editionId}`);
  const priceFile = path.join(dir, 'price');
  let price;
  if (fs.existsSync(priceFile)) {
    price = contract.toWei(fs.readFileSync(priceFile, 'utf8').trim());
    if (price.length < 16 || price.length > 22) {
      throw new Error(`Invalid price in ${dir} : ${price}`);
    }
  }
  await setEditionAsset(editionId, dir, price);
  let profileFile;
  fs.readdirSync(dir, { withFileTypes: true }).every((f) => {
    if (f.name.startsWith('profile')) {
      profileFile = f.name;
      return false;
    }
    return true;
  });
  if (profileFile) {
    await imgSvc.setEditionImg(
      editionId,
      fs.createReadStream(path.join(dir, profileFile)),
    );
    await editionSvc.setImgIsProfilePic(editionId, true);
  }
  logger.info('Edition created.');
}

(async (argv) => {
  if (argv.length !== 4) {
    help();
    return;
  }

  await sql.runWithCnx(async () => {
    await createEdition(parseInt(argv[2], 10), argv[3]);
  });
  scriptEnd();
})(process.argv);
