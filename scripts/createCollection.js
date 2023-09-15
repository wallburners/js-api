import fs from 'fs';
import path from 'path';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import tagSvc from '../services/TagService.js';
import imgSvc from '../services/ImgService.js';

function help() {
  process.stdout.write(
    `node scripts/createCollection.js folder
       where folder contains meta.json, main.jpg and description.LN.md\n`,
  );
  sql.end();
  web3.end();
}

async function createCollectionFromFolder(dir) {
  const descFr = fs.readFileSync(path.join(dir, 'description.fr.md'), 'utf8');
  const descEn = fs.readFileSync(path.join(dir, 'description.en.md'), 'utf8');
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json')));
  meta.description = { fr: descFr, en: descEn };
  if (meta.dns === undefined) {
    meta.dns = 'wallburners.art';
    logger.warn('Assuming this is a wallburners.art collection.');
  }
  const coll = await tagSvc.createTagInfo(meta.tag, meta);
  logger.info(`Successfully created collection ${coll.tag} : ${coll.name}`);
  logger.info('Setting image.');
  const [mainImg] = fs.readdirSync(dir).filter((f) => f.startsWith('main'));
  await imgSvc.setTagImg(
    meta.dns,
    coll.tag,
    fs.createReadStream(path.join(dir, mainImg)),
  );
}

(async (argv) => {
  if (argv.length !== 3) {
    help();
    return;
  }
  await createCollectionFromFolder(argv[2]);
  logger.info('Collection created.');
  sql.end();
  web3.end();
})(process.argv);
