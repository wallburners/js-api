import fs from 'fs';
import path from 'path';
import ffmpeg from 'fluent-ffmpeg';

import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';
import cleanPlatform from '../utils/cleanPlatform.js';

import config from '../config.js';

import burnSvc from '../services/BurnService.js';
import assetSvc from '../services/AssetService.js';
import imgSvc from '../services/ImgService.js';
import contractSvc from '../services/ContractService.js';

const CUT_TRAILER_AT_S = 20;
const TAKE_THUMBNAIL_AT_S = 5;

async function uploadFile(
  editionId,
  fileName,
  defaultAsset,
  trailerFileName,
  thumbFileName,
) {
  const nameWithExt = path.basename(fileName);
  const ext = path.extname(nameWithExt);
  const name = nameWithExt.slice(0, -ext.length);
  logger.debug(`${nameWithExt} = ${name} + ${ext}`);
  await assetSvc.setAsset(
    editionId,
    name,
    fs.createReadStream(fileName),
    thumbFileName ? fs.createReadStream(thumbFileName) : undefined,
    trailerFileName ? fs.createReadStream(trailerFileName) : undefined,
    undefined,
    defaultAsset,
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
    undefined,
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

function getThumb(dir, fName) {
  const existingThumbArray = ['jpg', 'png', 'webp'].map((ext) => fName.replace(
    /\.[A-Za-z0-9]+$/,
    `_thumbnail.${ext}`,
  )).filter((f) => fs.existsSync(path.join(dir, f)));
  if (existingThumbArray.length === 0) {
    return undefined;
  }
  if (existingThumbArray.length > 1) {
    logger.warn(
      `Too many thumbnails for ${fName}. Using first of ${existingThumbArray}`,
    );
  }
  return existingThumbArray[0];
}

function getOrBuildThumb(dir, video) {
  let thumbnail = getThumb(dir, video);
  if (thumbnail === undefined) {
    thumbnail = video.replace('.mp4', '_thumbnail.jpg');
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
  const thumbnailFileName = path.join(dir, thumbnail);
  logger.debug(`Thumbnail ${thumbnailFileName} provided`);
  return new Promise((resolve) => { resolve(thumbnail); });
}

function renameFile(dir, fileName) {
  const newName = fileName.replace(/\.mp4$/i, '.mp4')
    .replace(/\.JPE?G$/i, '.jpg')
    .replace(/\.PNG/i, '.png')
    .replace(/\.GIF/i, '.gif')
    .replace(/\.WEBP/i, '.webp')
    .replace(/\.GLB/i, '.glb');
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
        `${editionId}-main.webp`,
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
        const newPrice = await burnSvc.onSale(
          editionId,
          rank,
          price,
          null,
          null,
        );
        logger.info(`${editionId}/${rank} now on sale at ${newPrice} wei`);
      }
      logger.info(`Uploading certificate ${f}`);
      // eslint-disable-next-line no-await-in-loop
      await uploadCertificate(editionId, rank, path.join(dir, f));
    } else if (
      !f.startsWith('description') && !f.includes('price')
      && !f.startsWith('profile')
      && f.indexOf('thumbnail') === -1
    ) {
      logger.info(`Uploading image ${f}`);
      const thumbnail = getThumb(dir, f);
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

async function setMetaDNS(meta) {
  if (meta.dns !== undefined) {
    const contracts = await contractSvc.getAllContracts();
    const newDNS = contracts.filter(
      (c) => cleanPlatform(c.dns) === cleanPlatform(meta.dns),
    ).pop()?.dns;
    if (newDNS === undefined) {
      throw new NotFoundError(`Invalid domain ${meta.dns} - no match.`);
    } else {
      meta.dns = newDNS;
    }
  } else {
    meta.dns = 'wallburners.art';
    logger.warn('Assuming domain to be wallburners.art.');
  }
}

function getPrices(contract, dir) {
  function getPrice(priceType) {
    const priceFile = path.join(dir, priceType);
    let price;
    if (fs.existsSync(priceFile)) {
      price = contract.toWei(fs.readFileSync(priceFile, 'utf8').trim());
      if (price.length < 16 || price.length > 22) {
        throw new Error(`Invalid ${priceType} in ${dir} : ${price}`);
      }
    }
    return price;
  }
  const price = getPrice('price');
  const infiniteSupplyPrice = getPrice('infinite_supply_price');
  return { price, infiniteSupplyPrice };
}

export {
  setEditionAsset,
  descriptionFromFiles,
  setMetaDNS,
  getPrices,
};
