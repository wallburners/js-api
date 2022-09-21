import path from 'path';
import fs from 'fs';
import sharp from 'sharp';
import fileType from 'file-type';
import stream from 'node:stream';
import os from 'node:os';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import LN from '../utils/LanguageNegotiator.js';
import cleanPlatform from '../utils/cleanPlatform.js';
import UnsupportedFormatError from '../utils/UnsupportedFormatError.js';

import Rareness from '../models/Rareness.js';

import contractSvc from './ContractService.js';

import config from '../config.js';

const IMG_FORMATS = ['svg', 'gif', 'png', 'jpg'];
const WORK_LIST_W = 400;
const IMG_FOLDER = path.join(config.asset.folder, 'img');
['unrevealed', 'edition', 'artwork', 'curator', 'collector', 'burn',
  'unrevealedburn',
].forEach((dir) => {
  if (!fs.existsSync(path.join(IMG_FOLDER, dir))) {
    fs.mkdirSync(path.join(IMG_FOLDER, dir), { recursive: true });
  }
});

async function buildDefaultCollectorImg(collectorId, ethAddr, dns) {
  const logo = path.join('resources', cleanPlatform(dns), 'avatar-logo.png');
  const background = `#${ethAddr.slice(-6)}`;
  logger.debug(`Default avatar for ${collectorId} : ${background}`);
  const fileName = path.join(
    config.asset.folder,
    'img',
    'collector',
    `${collectorId}.jpg`,
  );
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
  const burnNo = await sharp(Buffer.from(`
    <svg width="210" height="48">
      <text y="30" x="24" font-size="24" font-weight="bold" fill="#ff8a00">
        #${rank.toString().padStart(3, '0')}${rarenessText}
      </text>
    </svg>`)).png().toBuffer();
  const wallburners = await sharp(Buffer.from(`
    <svg width="190" height="48">
      <text y="30" font-size="24" font-weight="bold" fill="#fff">
        ${cleanPlatform(dns)}
      </text>
    </svg>`)).png().toBuffer();
  const background = '#000000';
  let proc = sharp(baseBurnFile);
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
    { input: burnNo, gravity: 'northwest' },
    { input: wallburners, gravity: 'northeast' },
  ]).jpeg();
  await proc.toFile(burnFile);
}

async function buildBurnImg(editionId, rank, rarenessCode, dns) {
  let baseBurnFile = path.join(
    config.asset.folder,
    'img',
    'burn',
    `${editionId}.jpg`,
  );
  if (!fs.existsSync(baseBurnFile)) {
    baseBurnFile = path.join(
      config.asset.folder,
      'img',
      'edition',
      `${editionId}.jpg`,
    );
    if (!fs.existsSync(baseBurnFile)) {
      logger.info(`No base image for burn ${editionId}/${rank} - not building`);
      return;
    }
  }
  const burnFolder = path.join(
    config.asset.folder,
    'img',
    'burn',
    `${editionId}`,
  );
  await fs.promises.mkdir(burnFolder, { recursive: true });
  const burnFile = path.join(burnFolder, `${rank}.jpg`);
  await burnOverlay(baseBurnFile, burnFile, dns, rank, rarenessCode);
  logger.debug(`Image for burn ${editionId}/${rank} generated. \\o/`);
}

async function buildUnrevealedBurnImg(workId, workRank, dns) {
  let baseUnrevealedBurnFile = path.join(
    config.asset.folder,
    'img',
    'unrevealedburn',
    `${workId}.jpg`,
  );
  if (!fs.existsSync(baseUnrevealedBurnFile)) {
    baseUnrevealedBurnFile = path.join(
      config.asset.folder,
      'img',
      'artwork',
      `${workId}-list.jpg`,
    );
    if (!fs.existsSync(baseUnrevealedBurnFile)) {
      logger.info(
        `No base image for unrevealed burn ${workId}/${workRank} => no build`,
      );
      return;
    }
  }
  const unrevealedBurnFolder = path.join(
    config.asset.folder,
    'img',
    'unrevealedburn',
    `${workId}`,
  );
  await fs.promises.mkdir(unrevealedBurnFolder, { recursive: true });
  const unrevealedBurnFile = path.join(unrevealedBurnFolder, `${workRank}.jpg`);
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

async function deleteBurnImg(editionId, rank) {
  const burnFile = path.join(
    config.asset.folder,
    'img',
    'burn',
    `${editionId}`,
    `${rank}.jpg`,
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
  const authorityFolder = path.join(config.asset.folder, 'img', folder);
  await fs.promises.mkdir(authorityFolder, { recursive: true });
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
  const folder = path.join(config.asset.folder, 'img', 'tag');
  await fs.promises.mkdir(folder, { recursive: true });
  const fileName = path.join(folder, `${tag}.jpg`);
  logger.debug(`Resizing and converting to jpg ${fileName}`);
  const resizer = sharp().resize({ width: 1000 })
    .jpeg();
  await new Promise((resolve) => {
    const writeStream = fs.createWriteStream(fileName);
    writeStream.on('finish', () => { resolve(); });
    mainStream.pipe(resizer).pipe(writeStream);
  });
  logger.debug(`Added ${fileName} for tag ${tag}`);
}

function workImg(artworkId, dns) {
  return `https://${dns}/img/artwork/${artworkId}.jpg`;
}

function workListImg(artworkId, dns) {
  return `https://${dns}/img/artwork/${artworkId}-list.jpg`;
}

function editionImg(editionId, dns) {
  return `https://${dns}/img/edition/${editionId}.jpg`;
}

function editionImgForApp(editionId, dns) {
  return `https://${dns}/img/edition/${editionId}-app.jpg`;
}

function burnImg(editionId, rank, dns) {
  return `https://${dns}/img/burn/${editionId}/${rank}.jpg`;
}

function unrevealedBurnImg(workId, workRank, dns) {
  return `https://${dns}/img/unrevealedburn/${workId}/${workRank}.jpg`;
}

function unrevealedWorkListImg(workId, dns) {
  return `https://${dns}/img/unrevealed/${workId}-list.webp`;
}

function curatorImg(curatorId) {
  return `${config.rootURL}/img/curator/${curatorId}.jpg`;
}

function artistImg(artistId) {
  return `${config.rootURL}/img/artist/${artistId}.jpg`;
}

function collectorImg(collectorId) {
  return `${config.rootURL}/img/collector/${collectorId}.jpg`;
}

function tagImg(tag) {
  return `${config.rootURL}/img/tag/${encodeURIComponent(tag)}.jpg`;
}

function invoice(transactionHash, dns) {
  return `https://${dns}/invoices/${transactionHash}.pdf`;
}

async function resizeAndSetImg(type, fileStream, width, fileName) {
  const mainStream = await fileType.stream(fileStream);
  const { ext: format } = mainStream.fileType;
  if (!IMG_FORMATS.includes(format)) {
    throw new UnsupportedFormatError(`Only images for ${type}.`);
  }
  logger.debug(`Resizing and converting to jpg ${fileName}`);
  const resizer = sharp().resize({ width }).jpeg();
  await new Promise((resolve) => {
    const writeStream = fs.createWriteStream(fileName);
    writeStream.on('finish', () => { resolve(); });
    mainStream.pipe(resizer).pipe(writeStream);
  });
}

async function getDNSByEdition(editionId) {
  const { dns } = await contractSvc.getContractByEdition(editionId);
  return dns;
}

async function buildAllBurnImg(editionId, dns) {
  const [rows] = await sql.query(
    'SELECT rank FROM burn WHERE edition_id=?',
    [editionId],
  );
  const rarenessCode = (new Rareness(rows.length)).rarenesscode;
  const tasks = rows.map(
    (row) => buildBurnImg(editionId, row.rank, rarenessCode, dns),
  );
  await Promise.all(tasks);
}

async function buildAllUnrevealedBurnImg(workId) {
  const [rows] = await sql.query(
    `SELECT artwork_rank, dns
     FROM pending_burn, contract
     WHERE contract.id = contract_id
     AND artwork_id=?  `,
    [workId],
  );
  const tasks = rows.map(
    (row) => buildUnrevealedBurnImg(workId, row.artwork_rank, row.dns),
  );
  await Promise.all(tasks);
}

async function setArtImg(artworkId, fileStream, width, name) {
  const fileName = path.join(
    config.asset.folder,
    'img',
    'artwork',
    `${name}.jpg`,
  );
  await resizeAndSetImg('artwork', fileStream, width, fileName);
  logger.debug(`Added ${fileName} for artwork ${artworkId}`);
}

async function setWorkListImg(artworkId, fileStream) {
  await setArtImg(artworkId, fileStream, WORK_LIST_W, `${artworkId}-list`);
  await buildAllUnrevealedBurnImg(artworkId);
}

async function setWorkImg(artworkId, fileStream) {
  await setArtImg(artworkId, fileStream, 1200, `${artworkId}`);
}

async function setEditionImg(editionId, fileStream) {
  const fileName = path.join(
    config.asset.folder,
    'img',
    'edition',
    `${editionId}.jpg`,
  );
  await resizeAndSetImg('edition', fileStream, 600, fileName);
  logger.debug(`Added ${fileName} for edition ${editionId}`);
}

async function setEditionImgForApp(editionId, fileStream) {
  const fileName = path.join(
    config.asset.folder,
    'img',
    'edition',
    `${editionId}-app.jpg`,
  );
  await resizeAndSetImg('edition for app', fileStream, 150, fileName);
  logger.debug(`Added ${fileName} for edition ${editionId} in app`);
}

async function setBaseImg(type, id, fileStream) {
  const burnFolder = path.join(config.asset.folder, 'img', type);
  await fs.promises.mkdir(burnFolder, { recursive: true });
  const fileName = path.join(burnFolder, `${id}.jpg`);
  await resizeAndSetImg(`base ${type}`, fileStream, 600, fileName);
  return fileName;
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
async function setProfileImg(editionId, fileStream) {
  const dnsPromise = getDNSByEdition(editionId);
  const fileName = await setBaseImg('burn', editionId, fileStream);
  logger.debug(`Added ${fileName} as base img for edition ${editionId} burns`);
  const dns = await dnsPromise;
  await buildAllBurnImg(editionId, dns);
}

async function setUnrevealedProfileImg(workId, fileStream) {
  const fileName = await setBaseImg('unrevealedburn', workId, fileStream);
  logger.debug(`${fileName} is base img for work ${workId} unrevealed burns`);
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
  setProfileImg,
  buildBurnImg,
  buildAllBurnImg,
  deleteBurnImg,
  buildImgForNewBurn,
  burnImg,
  setUnrevealedProfileImg,
  buildUnrevealedBurnImg,
  buildImgForNewUnrevealedBurn,
  unrevealedBurnImg,
  invoice,
};
