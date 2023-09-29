import fs from 'fs';
import path from 'path';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';
import artworkSvc from '../services/ArtworkService.js';
import editionSvc from '../services/EditionService.js';
import tagSvc from '../services/TagService.js';
import imgSvc from '../services/ImgService.js';
import burnSvc from '../services/BurnService.js';

import setEditionAsset from './metaFolderUtil.js';

function help() {
  process.stdout.write('node scripts/createAEB.js folder');
  sql.end();
  web3.end();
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

async function createEdition(artworkId, dir) {
  const description = descriptionFromFiles(dir);
  const editionId = await editionSvc.createEdition({ artworkId, description });
  logger.info(`Successfully created edition ${editionId}`);
  const priceFile = path.join(dir, 'price');
  let price;
  if (fs.existsSync(priceFile)) {
    price = web3.utils.toWei(fs.readFileSync(priceFile, 'utf8').trim());
    if (price.length < 16 || price.length > 22) {
      throw new Error(`Invalid price in ${dir} : ${price}`);
    }
  }
  await setEditionAsset(editionId, dir, price);
  let profileFile;
  fs.readdirSync(dir, { withFileTypes: true }).every((f) => {
    if (f.name.startsWith('profile')) {
      profileFile = f.name;
      return false;
    }
    return true;
  });
  if (profileFile) {
    await imgSvc.setEditionImg(
      editionId,
      fs.createReadStream(path.join(dir, profileFile)),
    );
    await editionSvc.setImgIsProfilePic(editionId, true);
  }
  logger.info('Edition created.');
}

async function setUnrevealedBurnImg(workId, maxRank, unrevealedDir) {
  const dirList = fs.readdirSync(unrevealedDir, { withFileTypes: true });
  for (let i = 0; i < dirList.length; i++) {
    const f = dirList[i].name;
    const filenameRank = parseInt(f, 10);
    if (!Number.isNaN(filenameRank)) {
      if (filenameRank > maxRank) {
        logger.info(`Ignoring ${f} because max rank is ${maxRank}`);
      } else {
        // eslint-disable-next-line no-await-in-loop
        await imgSvc.setUnrevealedBurnImg(
          workId,
          filenameRank,
          fs.createReadStream(path.join(unrevealedDir, f)),
        );
      }
    } else {
      logger.info(`Ignoring ${f} because it does not contain a rank`);
    }
  }
}

async function setArtist(artworkId, artistName, contractId) {
  const [rows] = await sql.query(
    `SELECT artist.id FROM artist, contract
     WHERE artist.name=? AND contract.dns = artist.dns
     AND contract.id=?`,
    [artistName, contractId],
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

async function createAEB(dir) {
  const rawdescription = descriptionFromFiles(dir, '');
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json')));
  if (meta.latitude > 90 || meta.latitude < -90) {
    meta.latitude /= 1e7;
    meta.longitude /= 1e7;
  }
  const prerevealDescription = descriptionFromFiles(dir, 'prereveal_');
  const adminWork = {
    ...meta,
    lat: meta.latitude,
    long: meta.longitude,
    timestamp: new Date(meta.birth).getTime() / 1000,
    droptimestamp: new Date(meta.dropdate).getTime() / 1000,
    rawdescription,
  };
  if (prerevealDescription) {
    adminWork.prerevealrawdescription = prerevealDescription;
  }
  if (meta.revealdate) {
    adminWork.revealtimestamp = new Date(meta.revealdate).getTime() / 1000;
    if (meta.prerevealprice) {
      const weiPrice = web3.utils.toWei(meta.prerevealprice);
      if (weiPrice.length < 16 || weiPrice.length > 22) {
        throw new Error(`Invalid pre-reveal price : ${meta.prerevealprice}`);
      }
      adminWork.prerevealprice = weiPrice;
    } else {
      throw new Error('prerevealprice is mandatory when you set revealdate');
    }
  }
  if (meta.contractid) {
    adminWork.contractid = meta.contractid;
  } else {
    // WBR is #1
    adminWork.contractid = 1;
  }
  const artworkId = await artworkSvc.createArtwork(adminWork);
  logger.info(`Successfully created artwork ${meta.name} : ${artworkId}`);
  if (meta.artist) {
    await setArtist(artworkId, meta.artist, adminWork.contractid);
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
    const noExt = f.name.split('.').slice(0, -1).join('.');
    if (noExt === 'banner') {
      // eslint-disable-next-line no-await-in-loop
      await imgSvc.setWorkImg(
        artworkId,
        fs.createReadStream(path.join(dir, f.name)),
      );
    } else if (noExt === 'list') {
      // eslint-disable-next-line no-await-in-loop
      await imgSvc.setWorkListImg(
        artworkId,
        fs.createReadStream(path.join(dir, f.name)),
      );
    } else if (noExt === 'prereveal_list') {
      // eslint-disable-next-line no-await-in-loop
      await imgSvc.setUnrevealedWorkListImg(
        artworkId,
        fs.createReadStream(path.join(dir, f.name)),
      );
    } else if (noExt === 'prereveal_profile') {
      // eslint-disable-next-line no-await-in-loop
      await imgSvc.setUnrevealedWorkImg(
        artworkId,
        fs.createReadStream(path.join(dir, f.name)),
      );
    } else if (f.isDirectory() && f.name !== 'unrevealed') {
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
  if (adminWork.revealtimestamp) {
    const [[{ burnCount }]] = await sql.query(
      `SELECT COUNT(*) burnCount FROM burn, edition
       WHERE burn.edition_id=edition.id
       AND edition.artwork_id=?`,
      [artworkId],
    );
    const [[{ pendingBurnCount }]] = await sql.query(
      `SELECT COUNT(*) pendingBurnCount FROM pending_burn
       WHERE pending_burn.artwork_id=?`,
      [artworkId],
    );
    const pendingBurnToCreate = burnCount - pendingBurnCount;
    logger.info(`${pendingBurnToCreate} unrevealed burns to create`);
    for (let i = 0; i < pendingBurnToCreate; i++) {
      // eslint-disable-next-line no-await-in-loop
      await burnSvc.createUnrevealedBurn(adminWork.contractid, artworkId);
    }
    await setUnrevealedBurnImg(
      artworkId,
      burnCount,
      path.join(dir, 'unrevealed'),
    );
  }
}

(async (argv) => {
  if (argv.length !== 3) {
    help();
    return;
  }

  const [,, dir] = argv;
  await sql.runWithCnx(async () => { await createAEB(dir); });
  sql.end();
  web3.end();
})(process.argv);
