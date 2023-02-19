import fs from 'fs';
import path from 'path';
import ffmpeg from 'fluent-ffmpeg';

import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import config from '../config.js';

import burnSvc from '../services/BurnService.js';
import assetSvc from '../services/AssetService.js';
import imgSvc from '../services/ImgService.js';

const CUT_TRAILER_AT_S = 20;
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
  const existingThumbArray = ['jpg', 'png'].map((ext) => video.replace(
    '.mp4',
    `_thumbnail.${ext}`,
  )).filter((f) => fs.existsSync(path.join(dir, f)));
  if (existingThumbArray.length === 0) {
    const thumbnail = video.replace('.mp4', '_thumbnail.jpg');
    logger.debug(`Must build thumbnail ${dir}/${thumbnail}`);
    const videoFileName = path.join(dir, video);
    const thumbnailFileName = path.join(dir, thumbnail);
    return new Promise((resolve) => {
      ffmpeg(videoFileName).frames(1).screenshots({
        timestamps: [TAKE_THUMBNAIL_AT_S],
        filename: thumbnail,
        folder: dir,
      }).save(thumbnailFileName)
        .on('end', () => { resolve(thumbnail); });
    });
  }
  const thumbnail = existingThumbArray[0];
  const thumbnailFileName = path.join(dir, thumbnail);
  logger.debug(`Thumbnail ${thumbnailFileName} provided`);
  return new Promise((resolve) => { resolve(thumbnail); });
}

function renameFile(dir, fileName) {
  const newName = fileName.replace(/\.mp4$/i, '.mp4')
    .replace(/\.JPE?G$/i, '.jpg')
    .replace(/\.PNG/i, '.png').replace(/\.GIF/i, '.gif');
  if (fileName !== newName) {
    logger.debug(`Renaming ${fileName} to ${newName}`);
    fs.renameSync(path.join(dir, fileName), path.join(dir, newName));
  }
  return newName;
}

function burnImgStream(folder, rank) {
  if (fs.existsSync(folder)) {
    const f = fs.readdirSync(folder).find(
      (fileName) => rank === parseInt(fileName, 10),
    );
    return f ? fs.createReadStream(path.join(folder, f)) : undefined;
  }
  return undefined;
}

async function setEditionAsset(editionId, dir, price) {
  const dirList = fs.readdirSync(dir, { withFileTypes: true }).filter(
    (e) => e.isFile(),
  ).map((e) => e.name).sort();
  for (let i = 0; i < dirList.length; i++) {
    const f = renameFile(dir, dirList[i]);
    if (f.startsWith('main')) {
      logger.info(`Uploading main image ${f}`);
      // eslint-disable-next-line no-await-in-loop
      await uploadFile(editionId, path.join(dir, f), true);
      const markedImg = path.join(
        config.asset.folder,
        'img',
        'edition',
        `${editionId}-main.jpg`,
      );
      // eslint-disable-next-line no-await-in-loop
      await imgSvc.setEditionImg(editionId, fs.createReadStream(markedImg));
      // eslint-disable-next-line no-await-in-loop
      await imgSvc.setEditionImgForApp(
        editionId,
        fs.createReadStream(path.join(dir, f)),
      );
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
      // Example: 001_authent.pdff
      const filenameRank = parseInt(f, 10);
      let rank;
      if (!Number.isNaN(filenameRank)) {
        try {
          // eslint-disable-next-line no-await-in-loop
          await burnSvc.getBurnInfo(editionId, filenameRank);
          rank = filenameRank;
        } catch (err) {
          if (!(err instanceof NotFoundError)) {
            // Rethrow everything but not found
            throw err;
          }
        }
      }
      if (rank === undefined) {
        logger.info(`Creating burn for ${editionId}`);
        const fileStream = burnImgStream(path.join(dir, 'burns'), filenameRank);
        // eslint-disable-next-line no-await-in-loop
        rank = await burnSvc.createBurn(editionId, fileStream);
        logger.info(`Successfully created burn ${editionId}/${rank}`);
        if (rank !== filenameRank) {
          logger.warn(`Burn created for ${f} has rank ${rank} !!!`);
        }
      }
      if (price !== undefined && price !== 0 && price !== '0') {
        // eslint-disable-next-line no-await-in-loop
        const newPrice = await burnSvc.onSale(editionId, rank, price, null);
        logger.info(`${editionId}/${rank} now on sale at ${newPrice} wei`);
      }
      logger.info(`Uploading certificate ${f}`);
      // eslint-disable-next-line no-await-in-loop
      await uploadCertificate(editionId, rank, path.join(dir, f));
    } else if (
      !f.startsWith('description') && !f.startsWith('price')
      && !f.startsWith('profile')
      && f.indexOf('thumbnail') === -1
    ) {
      logger.info(`Uploading image ${f}`);
      let thumbnail = f.replace(/\.([a-zA-Z0-9]*)/, '_thumbnail.$1');
      if (!fs.existsSync(path.join(dir, thumbnail))) {
        thumbnail = null;
      }
      // eslint-disable-next-line no-await-in-loop
      await uploadFile(
        editionId,
        path.join(dir, f),
        false,
        null,
        thumbnail ? path.join(dir, thumbnail) : null,
      );
    }
  }
}

export default setEditionAsset;
