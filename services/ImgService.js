import path from 'path';
import fs from 'fs';
import sharp from 'sharp';
import fileType from 'file-type';
import stream from 'node:stream';
import crypto from 'crypto';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import LN from '../utils/LanguageNegotiator.js';
import cleanPlatform from '../utils/cleanPlatform.js';
import UnsupportedFormatError from '../utils/UnsupportedFormatError.js';

import Rareness from '../models/Rareness.js';

import contractSvc from './ContractService.js';

import config from '../config.js';

const IMG_FORMATS = ['svg', 'gif', 'png', 'jpg', 'webp'];
const WORK_LIST_W = 400;
const IMG_FOLDER = path.join(config.asset.folder, 'img');
['unrevealed', 'edition', 'artwork', 'curator', 'collector', 'burn',
  'artist', 'tag',
].forEach((dir) => {
  if (!fs.existsSync(path.join(IMG_FOLDER, dir))) {
    fs.mkdirSync(path.join(IMG_FOLDER, dir), { recursive: true });
  }
});

class NoImgForEditionError extends Error {}
class NoImgForUnrevealedWorkError extends Error {}

async function buildDefaultCollectorImg(collectorId, ethAddr, dns) {
  const logo = path.join('resources', cleanPlatform(dns), 'avatar-logo.png');
  const colorHex = ethAddr ? ethAddr.slice(-6)
    : crypto.randomBytes(3).toString('hex');
  const background = `#${colorHex}`;
  logger.debug(`Default avatar for ${collectorId} : ${background}`);
  const fileName = path.join(IMG_FOLDER, 'collector', `${collectorId}.jpg`);
  await sharp(logo).flatten({ background }).jpeg().toFile(fileName);
  logger.debug('Avatar generated. \\o/');
}

async function burnOverlay(baseBurnFile, burnFile, dns, rank, rarenessCode) {
  logger.debug(`Creating burn image ${burnFile} from ${baseBurnFile}`);
  const { width, height } = await sharp(baseBurnFile).metadata();
  let rarenessText = '';
  if (rarenessCode) {
    const enRareness = new LN('en', dns).bestForKey('rarenesslabel');
    rarenessText = ` - ${enRareness[rarenessCode]}`;
  }
  const transparent = {
    r: 0,
    g: 0,
    b: 0,
    alpha: 0,
  };
  const finalHeight = (height > width) ? height : height + 48;
  const extent = { bottom: finalHeight - 48, background: transparent };
  const burnNo = await sharp(Buffer.from(`
    <svg width="210" height="48">
      <text y="30" x="24" font-size="24" font-weight="bold" fill="#ff8a00">
        #${rank.toString().padStart(3, '0')}${rarenessText}
      </text>
    </svg>`)).extend({ ...extent, right: width - 210 }).png().toBuffer();
  const wallburners = await sharp(Buffer.from(`
    <svg width="190" height="48">
      <text y="30" font-size="24" font-weight="bold" fill="#fff">
        ${cleanPlatform(dns)}
      </text>
    </svg>`)).extend({ ...extent, left: width - 190 }).png().toBuffer();
  const background = '#000000';
  let proc = sharp(baseBurnFile, { pages: -1 });
  if (height > width) {
    proc = proc.extract({
      top: 48,
      left: 0,
      width,
      height: height - 48,
    });
  }
  proc = proc.extend({ top: 48, background });
  proc = proc.composite([
    { input: burnNo, tile: true, gravity: 'north' },
    { input: wallburners, tile: true, gravity: 'north' },
  ]);
  if (burnFile.slice(-3) === 'jpg') {
    proc = proc.jpeg();
  } else {
    proc = proc.webp();
  }
  await proc.toFile(burnFile);
}

async function resizeAndSetImg(type, fileStream, width, fileName) {
  const mainStream = await fileType.stream(fileStream);
  const { ext: format } = mainStream.fileType;
  if (!IMG_FORMATS.includes(format)) {
    throw new UnsupportedFormatError(`Only images for ${type}.`);
  }
  logger.debug(`Resizing and converting to ${fileName}`);
  const resizer = fileName.slice(-3) === 'jpg'
    ? sharp().resize({ width }).jpeg()
    : sharp({ pages: -1 }).resize({ width }).webp();
  await new Promise((resolve) => {
    const writeStream = fs.createWriteStream(fileName);
    writeStream.on('finish', () => { resolve(); });
    mainStream.pipe(resizer).pipe(writeStream);
  });
}

async function buildBurnImg(editionId, rank, rarenessCode, dns) {
  const baseBurnFile = path.join(IMG_FOLDER, 'edition', `${editionId}.webp`);
  if (!fs.existsSync(baseBurnFile)) {
    throw new NoImgForEditionError(
      `No edition image to build image for burn ${editionId}/${rank}`,
    );
  }
  const burnFolder = path.join(IMG_FOLDER, 'burn', `${editionId}`);
  await fs.promises.mkdir(burnFolder, { recursive: true });
  const burnFile = path.join(burnFolder, `${rank}.webp`);
  await burnOverlay(baseBurnFile, burnFile, dns, rank, rarenessCode);
  logger.debug(`Image for burn ${editionId}/${rank} generated. \\o/`);
}

async function setBurnImg(editionId, rank, fileStream) {
  const burnFolder = path.join(IMG_FOLDER, 'burn', `${editionId}`);
  await fs.promises.mkdir(burnFolder, { recursive: true });
  const burnFile = path.join(burnFolder, `${rank}.webp`);
  await resizeAndSetImg('burn', fileStream, 600, burnFile);
  logger.debug(`Image set for burn ${editionId}/${rank}.`);
}

async function buildUnrevealedBurnImg(workId, workRank, dns) {
  const baseUnrevealedBurnFile = path.join(
    IMG_FOLDER,
    'unrevealed',
    `${workId}.webp`,
  );
  if (!fs.existsSync(baseUnrevealedBurnFile)) {
    throw new NoImgForUnrevealedWorkError(
      `No image to build image for unrevealed burn ${workId}/${workRank}`,
    );
  }
  const unrevealedFolder = path.join(IMG_FOLDER, 'unrevealed', `${workId}`);
  await fs.promises.mkdir(unrevealedFolder, { recursive: true });
  const unrevealedBurnFile = path.join(unrevealedFolder, `${workRank}.webp`);
  logger.debug(
    `Building image for unrevealed burn ${workId}/${workRank}.`,
  );
  await burnOverlay(
    baseUnrevealedBurnFile,
    unrevealedBurnFile,
    dns,
    workRank,
  );
  logger.debug(
    `Image for unrevealed burn ${workId}/${workRank} generated. \\o/`,
  );
}

async function setUnrevealedBurnImg(workId, rank, fileStream) {
  const unrevealedFolder = path.join(IMG_FOLDER, 'unrevealed', `${workId}`);
  await fs.promises.mkdir(unrevealedFolder, { recursive: true });
  const unrevealedBurnFile = path.join(unrevealedFolder, `${rank}.webp`);
  await resizeAndSetImg('unrevealed burn', fileStream, 600, unrevealedBurnFile);
  const [res] = await sql.query(
    `UPDATE pending_burn SET specific_img=1
     WHERE artwork_id=? AND artwork_rank=?`,
    [workId, rank],
  );
  sql.checkUpdateResult(res, `Specific img for unrevealed ${workId}/${rank}`);
  logger.debug(`Image set for unrevealed burn ${workId}/${rank}.`);
}

async function deleteBurnImg(editionId, rank) {
  const burnFile = path.join(
    IMG_FOLDER,
    'burn',
    `${editionId}`,
    `${rank}.webp`,
  );
  logger.debug(`Deleting ${burnFile}`);
  await fs.promises.rm(burnFile, { force: true });
}

async function setAuthorityImg(authId, folder, fileBuffer) {
  const input = sharp(fileBuffer);
  const { ext: format } = await fileType.fromBuffer(fileBuffer);
  if (!IMG_FORMATS.includes(format)) {
    throw new UnsupportedFormatError(`${format} not supported for ${folder}.`);
  }
  const authorityFolder = path.join(IMG_FOLDER, folder);
  const fileName = path.join(authorityFolder, `${authId}.jpg`);
  logger.debug(`Resizing and converting to jpg ${fileName}`);
  await input.resize({ width: 450, height: 450 }).toFile(fileName);
}

async function setArtistImg(artistId, fileBuffer) {
  await setAuthorityImg(artistId, 'artist', fileBuffer);
}

async function setCuratorImg(curatorId, fileBuffer) {
  await setAuthorityImg(curatorId, 'curator', fileBuffer);
}

async function setCollectorImg(collectorId, fileBuffer) {
  await setAuthorityImg(collectorId, 'collector', fileBuffer);
}

async function setTagImg(tag, fileStream) {
  const mainStream = await fileType.stream(fileStream);
  const { ext: format } = mainStream.fileType;
  if (!IMG_FORMATS.includes(format)) {
    throw new UnsupportedFormatError(`${format} not supported for tag.`);
  }
  const folder = path.join(IMG_FOLDER, 'tag');
  const fileName = path.join(folder, `${tag}.jpg`);
  logger.debug(`Resizing and converting to jpg ${fileName}`);
  const resizer = sharp().resize({ width: 1000 }).jpeg();
  await new Promise((resolve) => {
    const writeStream = fs.createWriteStream(fileName);
    writeStream.on('finish', () => { resolve(); });
    mainStream.pipe(resizer).pipe(writeStream);
  });
  logger.debug(`Added ${fileName} for tag ${tag}`);
}

function workImg(artworkId, dns) {
  return `https://${dns}/img/artwork/${artworkId}.webp`;
}

function workListImg(artworkId, dns) {
  return `https://${dns}/img/artwork/${artworkId}-list.webp`;
}

function editionImg(editionId, dns) {
  return `https://${dns}/img/edition/${editionId}.webp`;
}

function profileImgForApp(editionId, dns, imgIsProfilePic = false) {
  return imgIsProfilePic ? `https://${dns}/img/edition/${editionId}.jpg`
    : undefined;
}

function editionImgForApp(editionId, dns) {
  return `https://${dns}/img/edition/${editionId}-app.jpg`;
}

function burnImg(editionId, rank, dns) {
  return `https://${dns}/img/burn/${editionId}/${rank}.webp`;
}

function unrevealedBurnImg(workId, workRank, dns) {
  return `https://${dns}/img/unrevealed/${workId}/${workRank}.webp`;
}

function unrevealedWorkListImg(workId, dns) {
  return `https://${dns}/img/unrevealed/${workId}-list.webp`;
}

function unrevealedWorkImg(workId, dns) {
  return `https://${dns}/img/unrevealed/${workId}.webp`;
}

function curatorImg(curatorId, dns) {
  return `https://${dns}/img/curator/${curatorId}.jpg`;
}

function artistImg(artistId, dns) {
  return `https://${dns}/img/artist/${artistId}.jpg`;
}

function collectorImg(collectorId, dns) {
  return `https://${dns}/img/collector/${collectorId}.jpg`;
}

function tagImg(tag, dns) {
  return `https://${dns}/img/tag/${encodeURIComponent(tag)}.jpg`;
}

function invoice(transactionHash, dns) {
  return `https://${dns}/invoices/${transactionHash}.pdf`;
}

async function getDNSByEdition(editionId) {
  const { dns } = await contractSvc.getContractByEdition(editionId);
  return dns;
}

async function buildAllBurnImg(editionId, dns) {
  const [rows] = await sql.query(
    'SELECT rank, specific_img FROM burn WHERE edition_id=?',
    [editionId],
  );
  const rarenessCode = (new Rareness(rows.length)).rarenesscode;
  const tasks = rows.map((row) => {
    if (row.specific_img === 0) {
      return buildBurnImg(editionId, row.rank, rarenessCode, dns);
    }
    logger.debug(`Burn ${editionId}/${row.rank}: do not overwrite.`);
    return undefined;
  });
  await Promise.all(tasks);
}

async function buildAllUnrevealedBurnImg(workId) {
  const [rows] = await sql.query(
    `SELECT artwork_rank, specific_img, dns
     FROM pending_burn, contract
     WHERE contract.id = contract_id
     AND artwork_id=?  `,
    [workId],
  );
  const tasks = rows.map((row) => {
    if (row.specific_img === 0) {
      return buildUnrevealedBurnImg(workId, row.artwork_rank, row.dns);
    }
    logger.debug(
      `Unrevealed burn ${workId}/${row.artwork_rank}: do not overwrite.`,
    );
    return undefined;
  });
  await Promise.all(tasks);
}

async function setArtImg(artworkId, fileStream, width, name) {
  const fileName = path.join(IMG_FOLDER, 'artwork', `${name}.webp`);
  await resizeAndSetImg('artwork', fileStream, width, fileName);
  logger.debug(`Added ${fileName} for artwork ${artworkId}`);
}

async function setWorkListImg(artworkId, fileStream) {
  await setArtImg(artworkId, fileStream, WORK_LIST_W, `${artworkId}-list`);
}

async function setWorkImg(artworkId, fileStream) {
  await setArtImg(artworkId, fileStream, 1200, `${artworkId}`);
  await buildAllUnrevealedBurnImg(artworkId);
}

async function setEditionImg(editionId, fileStream) {
  const dnsPromise = getDNSByEdition(editionId);
  const fileNameWEBP = path.join(IMG_FOLDER, 'edition', `${editionId}.webp`);
  await resizeAndSetImg('edition', fileStream, 600, fileNameWEBP);
  const fileNameJPG = path.join(IMG_FOLDER, 'edition', `${editionId}.jpg`);
  await resizeAndSetImg(
    'edition',
    fs.createReadStream(fileNameWEBP),
    600,
    fileNameJPG,
  );
  logger.debug(
    `Added ${fileNameJPG} and ${fileNameWEBP} for edition ${editionId}`,
  );
  const dns = await dnsPromise;
  await buildAllBurnImg(editionId, dns);
}

async function setEditionImgForApp(editionId, fileStream) {
  const fileName = path.join(IMG_FOLDER, 'edition', `${editionId}-app.jpg`);
  await resizeAndSetImg('edition for app', fileStream, 150, fileName);
  logger.debug(`Added ${fileName} for edition ${editionId} in app`);
}

async function buildImgForNewBurn(editionId, rank, dns) {
  const rarenessCode = (new Rareness(rank)).rarenesscode;
  const previousRarenessCode = (new Rareness(rank - 1)).rarenesscode;
  if (previousRarenessCode === rarenessCode) {
    await buildBurnImg(editionId, rank, rarenessCode, dns);
  } else {
    await buildAllBurnImg(editionId, dns);
  }
}

async function buildImgForNewUnrevealedBurn(workId, workRank) {
  // Rank is not shown, no need to recompute them when rareness change.
  const { dns } = await contractSvc.getContractByArtwork(workId);
  await buildUnrevealedBurnImg(workId, workRank, dns);
}

// This is the base image used to build burn images if present.
// It is only resized to 600px wide here and no watermark is applied.
// When building the burn images, the domain, rareness and rank are
// overlaid on this.
async function setUnrevealedWorkImg(workId, fileStream) {
  const fileName = path.join(IMG_FOLDER, 'unrevealed', `${workId}.webp`);
  await resizeAndSetImg('unrevealed', fileStream, 600, fileName);
  logger.debug(`${fileName} is unrevealed img for work ${workId}`);
  await buildAllUnrevealedBurnImg(workId);
}

async function setUnrevealedWorkListImg(workId, fileStream) {
  const dst = path.join(IMG_FOLDER, 'unrevealed', `${workId}-list.webp`);
  logger.debug(`Resize, convert and save to ${dst}`);
  await stream.promises.pipeline([
    fileStream,
    sharp({ pages: -1 }).resize({ width: WORK_LIST_W }).webp(),
    fs.createWriteStream(dst),
  ]);
  logger.debug(`Resize, convert and save to ${dst}: DONE`);
}

export default {
  setCuratorImg,
  curatorImg,
  setArtistImg,
  artistImg,
  setCollectorImg,
  buildDefaultCollectorImg,
  collectorImg,
  setTagImg,
  tagImg,
  setWorkListImg,
  setUnrevealedWorkListImg,
  unrevealedWorkListImg,
  workListImg,
  setWorkImg,
  workImg,
  editionImg,
  setEditionImg,
  editionImgForApp,
  setEditionImgForApp,
  profileImgForApp,
  buildBurnImg,
  buildAllBurnImg,
  deleteBurnImg,
  buildImgForNewBurn,
  setBurnImg,
  burnImg,
  NoImgForEditionError,
  unrevealedWorkImg,
  setUnrevealedWorkImg,
  buildUnrevealedBurnImg,
  buildImgForNewUnrevealedBurn,
  setUnrevealedBurnImg,
  unrevealedBurnImg,
  NoImgForUnrevealedWorkError,
  invoice,
};
