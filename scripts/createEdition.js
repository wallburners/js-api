import path from 'path';
import fs from 'fs';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';
import editionSvc from '../services/EditionService.js';
import imgSvc from '../services/ImgService.js';
import setEditionAsset from './metaFolderUtil.js';

function help() {
  process.stdout.write('node scripts/createEdition.js artworkId folder');
  sql.end();
  web3.end();
}

function descriptionFromFiles(dir, prefix = '') {
  const description = {};
  let found = false;
  const re = new RegExp(`${prefix}description\\.([a-z]*)\\.md`);
  fs.readdirSync(dir, { withFileTypes: true })
    .forEach((f) => {
      if (f.isFile()) {
        const match = re.exec(f.name);
        if (match) {
          found = true;
          const [, ln] = match;
          description[ln] = fs.readFileSync(path.join(dir, f.name), 'utf8');
        }
      }
    });
  if (found) {
    return description;
  }
  return null;
}

async function createEdition(artworkId, dir) {
  const description = descriptionFromFiles(dir);
  const editionId = await editionSvc.createEdition({ artworkId, description });
  logger.info(`Successfully created edition ${editionId}`);
  const priceFile = path.join(dir, 'price');
  let price;
  if (fs.existsSync(priceFile)) {
    price = web3.utils.toWei(fs.readFileSync(priceFile, 'utf8').trim());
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
  sql.end();
  web3.end();
})(process.argv);
