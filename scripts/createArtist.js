import fs from 'fs';
import path from 'path';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import imgSvc from '../services/ImgService.js';
import artistSvc from '../services/ArtistService.js';
import tagSvc from '../services/TagService.js';

function help() {
  process.stdout.write(
    `node scripts/createArtist.js name desc_fr desc_en img [social|tag]*
       where social is platform=profile
       and tag is any string (without = to avoid conflict with social)
OR node scripts/createArtists.js folder
       where folder contains meta.json, main.jpg and description.LN.md\n`,
  );
  sql.end();
  web3.end();
}

async function createArtistFromFolder(dir) {
  const descFr = fs.readFileSync(path.join(dir, 'description.fr.md'), 'utf8');
  const descEn = fs.readFileSync(path.join(dir, 'description.en.md'), 'utf8');
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json')));
  if (meta.dns === undefined) {
    meta.dns = 'wallburners.art';
    logger.warn('Assuming this is a wallburners.art artist.');
  }
  meta.description = { fr: descFr, en: descEn };
  const artist = await artistSvc.createArtist(meta);
  logger.info(`Successfully created artist ${meta.name} : ${artist.id}`);
  logger.info('Setting image.');
  const [mainImg] = fs.readdirSync(dir).filter((f) => f.startsWith('artist'));
  await imgSvc.setArtistImg(
    artist.id,
    fs.readFileSync(path.join(dir, mainImg)),
  );
  if (meta.social) {
    logger.info('Setting social medias.');
    const platformList = Object.entries(meta.social);
    for (let i = 0; i < platformList.length; i++) {
      // eslint-disable-next-line no-await-in-loop
      await artistSvc.setSocialMedia(
        artist.id,
        platformList[i][0],
        platformList[i][1],
      );
    }
  }
  if (meta.tags) {
    logger.info('Setting tags.');
    const tagList = meta.tags.split(',');
    for (let i = 0; i < tagList.length; i++) {
      // eslint-disable-next-line no-await-in-loop
      await tagSvc.addArtistTag(artist.id, tagList[i]);
    }
  }
}

async function createArtist(argv) {
  const artist = await artistSvc.createArtist({
    name: argv[2],
    description: { fr: argv[3], en: argv[4] },
  });
  logger.info(`Successfully created artist ${artist.id}`);
  logger.info('Setting image.');
  await imgSvc.setArtistImg(artist.id, fs.readFileSync(argv[5]));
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
}

(async (argv) => {
  if (argv.length === 3) {
    await sql.runWithCnx(async () => {
      await createArtistFromFolder(argv[2]);
    });
  } else if (argv.length < 6) {
    help();
    return;
  } else {
    await sql.runWithCnx(async () => { await createArtist(argv); });
  }
  logger.info('Artist created.');
  sql.end();
  web3.end();
})(process.argv);
