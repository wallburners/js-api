import fs from 'fs';
import path from 'path';
import ffmpeg from 'fluent-ffmpeg';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import editionSvc from '../services/EditionService.js';
import assetSvc from '../services/AssetService.js';

function help() {
  process.stdout.write('node scripts/setAsset.js editionId folder');
}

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

function getOrBuildTrailer(dir, video) {
  const trailer = video.replace('.mp4', '_trailer.mp4');
  const videoFileName = path.join(dir, video);
  const trailerFileName = path.join(dir, trailer);
  if (!fs.existsSync(trailerFileName)) {
    logger.debug(`Must build trailer ${trailerFileName}`);
    return new Promise((resolve) => {
      ffmpeg(videoFileName).duration(10).save(trailerFileName).on(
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
        timestamps: [5],
        filename: thumbnail,
        folder: dir,
      }).save(thumbnailFileName)
        .on('end', () => { resolve(thumbnail); });
    });
  }
  logger.debug(`Thumbnail ${thumbnailFileName} provided`);
  return new Promise((resolve) => { resolve(thumbnail); });
}

(async (argv) => {
  if (argv.length !== 4) {
    help();
    sql.end();
    web3.currentProvider.disconnect();
    return;
  }

  const [,, editionId, dir] = argv;
  const workInfo = await editionSvc.getEditionInfo(editionId, null);
  logger.info(`Setting images for edition ${editionId} (${workInfo.name}).`);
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
    } else if (
      !f.startsWith('description') && !f.startsWith('price')
      && !f.endsWith('pdf') && f.indexOf('thumbnail') === -1
    ) {
      logger.info(`Uploading image ${f}`);
      // eslint-disable-next-line no-await-in-loop
      await uploadFile(editionId, path.join(dir, f), false);
    } else {
      logger.info(`Ignoring ${f}`);
    }
  }
  sql.end();
  web3.currentProvider.disconnect();
})(process.argv);
