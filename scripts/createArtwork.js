import fs from 'fs';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';
import artworkSvc from '../services/ArtworkService.js';
import assetSvc from '../services/AssetService.js';

function help() {
  process.stdout.write('node scripts/createArtwork.js name desc_fr desc_en lat long birth imgBanner imgList [dropdate] with dates as YYYY-MM-DD');
}

(async (argv) => {
  if (argv.length < 10 || argv.length > 11) {
    help();
    sql.end();
    web3.currentProvider.disconnect();
    return;
  }

  const artworkId = await artworkSvc.createArtwork({
    name: argv[2],
    description: { fr: argv[3], en: argv[4] },
    latitude: parseInt(argv[5], 10),
    longitude: parseInt(argv[6], 10),
    birth: argv[7],
    dropdate: argv.length === 11 ? argv[10] : undefined,
  });
  logger.info(`Successfully created artwork ${artworkId}`);
  logger.info('Setting images.');
  await assetSvc.setArtworkImg(artworkId, fs.createReadStream(argv[8]));
  await assetSvc.setShortArtworkImg(artworkId, fs.createReadStream(argv[9]));
  logger.info('Artwork created.');
  sql.end();
  web3.currentProvider.disconnect();
})(process.argv);
