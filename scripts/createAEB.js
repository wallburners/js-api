import fs from 'fs';
import path from 'path';
import ffmpeg from 'fluent-ffmpeg';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';
import artworkSvc from '../services/ArtworkService.js';
import editionSvc from '../services/EditionService.js';
import tagSvc from '../services/TagService.js';
import burnSvc from '../services/BurnService.js';
import assetSvc from '../services/AssetService.js';

function help() {
  process.stdout.write('node scripts/createAEB.js folder');
}

const CUT_TRAILER_AT_S = 10;
const TAKE_THUMBNAIL_AT_S = 5;

async function uploadFile(
  editionId,
  fileName,
  defaultAsset,
  trailerFileName = null,
  thumbFileName = null,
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
    undefined,
    thumbFileName !== null ? fs.createReadStream(thumbFileName) : undefined,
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

function getOrBuildTrailer(dir, video) {
  const trailer = video.replace('.mp4', '_trailer.mp4');
  const videoFileName = path.join(dir, video);
  const trailerFileName = path.join(dir, trailer);
  if (!fs.existsSync(trailerFileName)) {
    logger.debug(`Must build trailer ${trailerFileName}`);
    return new Promise((resolve) => {
      ffmpeg(videoFileName).duration(CUT_TRAILER_AT_S).save(trailerFileName).on(
        'end',
        () => { resolve(trailer); },
      );
    });
  }
  logger.debug(`Trailer ${trailerFileName} provided`);
  return new Promise((resolve) => { resolve(trailer); });
}

function getOrBuildThumb(dir, video) {
  const thumbnail = video.replace('.mp4', '_thumbnail.png');
  const videoFileName = path.join(dir, video);
  const thumbnailFileName = path.join(dir, thumbnail);
  if (!fs.existsSync(thumbnailFileName)) {
    logger.debug(`Must build thumbnail ${dir}/${thumbnail}`);
    return new Promise((resolve) => {
      ffmpeg(videoFileName).frames(1).screenshots({
        timestamps: [TAKE_THUMBNAIL_AT_S],
        filename: thumbnail,
        folder: dir,
      }).save(thumbnailFileName)
        .on('end', () => { resolve(thumbnail); });
    });
  }
  logger.debug(`Thumbnail ${thumbnailFileName} provided`);
  return new Promise((resolve) => { resolve(thumbnail); });
}

async function createEdition(artworkId, dir) {
  const descFr = fs.readFileSync(path.join(dir, 'description.fr.md'), 'utf8');
  const descEn = fs.readFileSync(path.join(dir, 'description.en.md'), 'utf8');
  const editionId = await editionSvc.createEdition({
    artworkId, description: { fr: descFr, en: descEn },
  });
  logger.info(`Successfully created edition ${editionId}`);
  const priceFile = path.join(dir, 'price');
  let price = '0';
  if (fs.existsSync(priceFile)) {
    price = web3.utils.toWei(fs.readFileSync(priceFile, 'utf8').trim());
    if (price.length < 16 || price.length > 22) {
      throw new Error(`Invalid price in ${dir} : ${price}`);
    }
  }
  const dirList = fs.readdirSync(dir).sort();
  for (let i = 0; i < dirList.length; i++) {
    const f = dirList[i];
    if (f.startsWith('main')) {
      logger.info(`Uploading main image ${f}`);
      // eslint-disable-next-line no-await-in-loop
      await uploadFile(editionId, path.join(dir, f), true);
    } else if (f.endsWith('mp4')) {
      if (f.indexOf('trailer') === -1) {
        logger.info(`Uploading video ${f}`);
        // eslint-disable-next-line no-await-in-loop
        const [trailer, thumb] = await Promise.all([
          getOrBuildTrailer(dir, f),
          getOrBuildThumb(dir, f),
        ]);
        // eslint-disable-next-line no-await-in-loop
        await uploadFile(
          editionId,
          path.join(dir, f),
          false,
          path.join(dir, trailer),
          path.join(dir, thumb),
        );
      }
    } else if (f.endsWith('pdf')) {
      // eslint-disable-next-line no-await-in-loop
      const rank = await burnSvc.createBurn(editionId);
      logger.info(`Successfully created burn ${editionId}/${rank}`);
      if (price !== '0') {
        // eslint-disable-next-line no-await-in-loop
        const newPrice = await burnSvc.onSale(editionId, rank, price, null);
        logger.info(`${editionId}/${rank} now on sale at ${newPrice} wei`);
      }
      logger.info(`Uploading certificate ${f}`);
      // eslint-disable-next-line no-await-in-loop
      await uploadCertificate(editionId, rank, path.join(dir, f));
    } else if (
      !f.startsWith('description') && !f.startsWith('price')
      && f.indexOf('thumbnail') === -1
    ) {
      logger.info(`Uploading image ${f}`);
      // eslint-disable-next-line no-await-in-loop
      await uploadFile(editionId, path.join(dir, f), false);
    }
  }
  logger.info('Edition created.');
}

async function setArtist(artworkId, artistName) {
  const [rows] = await sql.query(
    'SELECT id FROM artist WHERE name=?',
    [artistName],
  );
  if (rows.length === 0) {
    logger.warn(`No artist named ${artistName}. Ignoring artist field.`);
  } else {
    const { id } = rows[0];
    logger.info(`Setting artist ${artistName} (${id}) for work ${artworkId}.`);
    sql.query(
      'INSERT INTO creator (artwork_id, artist_id) VALUES (?, ?)',
      [artworkId, id],
    );
  }
}

(async (argv) => {
  if (argv.length !== 3) {
    help();
    sql.end();
    web3.currentProvider.disconnect();
    return;
  }

  const [,, dir] = argv;
  const descFr = fs.readFileSync(path.join(dir, 'description.fr.md'), 'utf8');
  const descEn = fs.readFileSync(path.join(dir, 'description.en.md'), 'utf8');
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json')));
  meta.description = { fr: descFr, en: descEn };
  const artworkId = await artworkSvc.createArtwork(meta);
  logger.info(`Successfully created artwork ${meta.name} : ${artworkId}`);
  if (meta.artist) {
    await setArtist(artworkId, meta.artist);
  }
  if (meta.tags) {
    logger.info('Setting tags');
    const tagList = meta.tags.split(',');
    for (let i = 0; i < tagList.length; i++) {
      // eslint-disable-next-line no-await-in-loop
      await tagSvc.addArtworkTag(artworkId, tagList[i]);
    }
  }
  logger.info('Setting images.');
  const editionList = [];
  const dirList = fs.readdirSync(dir, { withFileTypes: true });
  for (let i = 0; i < dirList.length; i++) {
    const f = dirList[i];
    if (f.name.startsWith('banner')) {
      // eslint-disable-next-line no-await-in-loop
      await assetSvc.setArtworkImg(artworkId, fs.createReadStream(path.join(
        dir,
        f.name,
      )));
    } else if (f.name.startsWith('list')) {
      // eslint-disable-next-line no-await-in-loop
      await assetSvc.setShortArtworkImg(
        artworkId,
        fs.createReadStream(path.join(dir, f.name)),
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
