import fs from 'fs';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';
import artworkSvc from '../services/ArtworkService.js';
import imgSvc from '../services/ImgService.js';

function help() {
  process.stdout.write('node scripts/createArtwork.js name desc_fr desc_en lat long birth imgBanner imgList [dropdate] with dates as YYYY-MM-DD');
  sql.end();
  web3.end();
}

(async (argv) => {
  if (argv.length < 10 || argv.length > 11) {
    help();
    return;
  }

  const artworkId = await artworkSvc.createArtwork({
    name: argv[2],
    rawdescription: { fr: argv[3], en: argv[4] },
    lat: parseInt(argv[5], 10) / 1e7,
    long: parseInt(argv[6], 10) / 1e7,
    timestamp: new Date(argv[7]).getTime() / 1000,
    droptimestamp: argv.length === 11
      ? new Date(argv[10]).getTime() / 1000
      : undefined,
    contractid: 1,
  });
  logger.info(`Successfully created artwork ${artworkId}`);
  logger.info('Setting images.');
  await imgSvc.setArtworkImg(artworkId, fs.createReadStream(argv[8]));
  await imgSvc.setShortArtworkImg(artworkId, fs.createReadStream(argv[9]));
  logger.info('Artwork created.');
  sql.end();
  web3.end();
})(process.argv);
