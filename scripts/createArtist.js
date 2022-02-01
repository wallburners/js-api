import fs from 'fs';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import assetSvc from '../services/AssetService.js';
import artistSvc from '../services/ArtistService.js';
import tagSvc from '../services/TagService.js';

function help() {
  process.stdout.write(
    `node scripts/createArtist.js name desc_fr desc_en img [social|tag]*
       where social is platform=profile
       and tag is any string (without = to avoid conflict with social)\n`,
  );
}

(async (argv) => {
  if (argv.length < 6) {
    help();
    sql.end();
    web3.currentProvider.disconnect();
    return;
  }

  const artist = await artistSvc.createArtist({
    name: argv[2],
    description: { fr: argv[3], en: argv[4] },
  });
  logger.info(`Successfully created artist ${artist.id}`);
  logger.info('Setting image.');
  await assetSvc.setArtistImg(artist.id, fs.readFileSync(argv[5]));
  for (let i = 6; i < argv.length; i++) {
    if (argv[i].indexOf('=') > 0) {
      const [platform, profile] = argv[i].split('=');
      logger.info(`Adding social ${platform}/${profile}`);
      // eslint-disable-next-line no-await-in-loop
      await artistSvc.setSocialMedia(artist.id, platform, profile);
    } else {
      logger.info(`Adding tag ${argv[i]}`);
      // eslint-disable-next-line no-await-in-loop
      await tagSvc.addArtistTag(artist.id, argv[i]);
    }
  }
  logger.info('Artist created.');
  sql.end();
  web3.currentProvider.disconnect();
})(process.argv);
