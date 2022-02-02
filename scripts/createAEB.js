import fs from 'fs';
import path from 'path';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';
import artworkSvc from '../services/ArtworkService.js';
import editionSvc from '../services/EditionService.js';
import burnSvc from '../services/BurnService.js';
import assetSvc from '../services/AssetService.js';

function help() {
  process.stdout.write('node scripts/createAEB.js name folder');
}

async function uploadFile(
  editionId, fileName, defaultAsset, trailerFileName = null,
) {
  const nameWithExt = path.basename(fileName);
  const ext = path.extname(nameWithExt);
  const name = nameWithExt.slice(0, -ext.length);
  logger.debug(`${nameWithExt} = ${name} + ${ext}`);
  await assetSvc.setAsset(
    editionId,
    name,
    fs.createReadStream(fileName),
    defaultAsset,
    trailerFileName !== null ? fs.createReadStream(trailerFileName) : undefined,
  );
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

async function createEdition(artworkId, dir) {
  const descFr = fs.readFileSync(path.join(dir, 'description.fr'));
  const descEn = fs.readFileSync(path.join(dir, 'description.en'));
  const editionId = await editionSvc.createEdition({
    artworkId, description: { fr: descFr, en: descEn },
  });
  logger.info(`Successfully created edition ${editionId}`);
  const dirList = fs.readdirSync(dir).sort();
  for (let i = 0; i < dirList.length; i++) {
    const f = dirList[i];
    if (f.indexOf('main') === 0) {
      logger.info(`Uploading main image ${f}`);
      // eslint-disable-next-line no-await-in-loop
      await uploadFile(editionId, path.join(dir, f), true);
    } else if (f.indexOf('mp4') > 0) {
      logger.info(`Uploading video ${f}`);
      if (f.indexOf('trailer') === -1) {
        const trailer = f.replace('.mp4', '_trailer.mp4');
        // eslint-disable-next-line no-await-in-loop
        await uploadFile(
          editionId, path.join(dir, f), false, path.join(dir, trailer),
        );
      }
    } else if (f.indexOf('pdf') > 0) {
      // eslint-disable-next-line no-await-in-loop
      const rank = await burnSvc.createBurn(editionId);
      logger.info(`Successfully created burn ${editionId}/${rank}`);
      logger.info(`Uploading certificate ${f}`);
      // eslint-disable-next-line no-await-in-loop
      await uploadCertificate(editionId, rank, path.join(dir, f));
    } else if (f.indexOf('description') !== 0) {
      logger.info(`Uploading image ${f}`);
      // eslint-disable-next-line no-await-in-loop
      await uploadFile(editionId, path.join(dir, f), false);
    }
  }
  logger.info('Edition created.');
}

(async (argv) => {
  if (argv.length !== 4) {
    help();
    sql.end();
    web3.currentProvider.disconnect();
    return;
  }

  const [,, name, dir] = argv;
  const descFr = fs.readFileSync(path.join(dir, 'description.fr'));
  const descEn = fs.readFileSync(path.join(dir, 'description.en'));
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json')));
  meta.description = { fr: descFr, en: descEn };
  meta.name = name;
  const artworkId = await artworkSvc.createArtwork(meta);
  logger.info(`Successfully created artwork ${artworkId}`);
  logger.info('Setting images.');
  const editionList = [];
  const dirList = fs.readdirSync(dir, { withFileTypes: true });
  for (let i = 0; i < dirList.length; i++) {
    const f = dirList[i];
    if (f.name.indexOf('banner') === 0) {
      // eslint-disable-next-line no-await-in-loop
      await assetSvc.setArtworkImg(artworkId, fs.createReadStream(path.join(
        dir,
        f.name,
      )));
    } else if (f.name.indexOf('list') === 0) {
      // eslint-disable-next-line no-await-in-loop
      await assetSvc.setShortArtworkImg(
        artworkId, fs.createReadStream(path.join(dir, f.name)),
      );
    } else if (f.isDirectory()) {
      editionList.push(f.name);
    }
  }
  logger.info('Artwork created.');
  const editionArray = editionList.sort((a, b) => a - b);
  for (let i = 0; i < editionArray.length; i++) {
    const d = editionArray[i];
    // eslint-disable-next-line no-await-in-loop
    await createEdition(artworkId, path.join(dir, d));
  }
  sql.end();
  web3.currentProvider.disconnect();
})(process.argv);
