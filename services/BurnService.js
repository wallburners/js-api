import sql from '../utils/db.js';
import logger from '../utils/logger.js';

import NotFoundError from '../utils/NotFoundError.js';
import TechnicalError from '../utils/TechnicalError.js';

import { Artwork, ArtworkShort } from '../models/Artwork.js';
import Edition from '../models/Edition.js';
import Burn from '../models/Burn.js';
import Rareness from '../models/Rareness.js';

import sqlSnippet from './SQLSnippet.js';
import assetSvc from './AssetService.js';

class BurnInfo extends Artwork {
  constructor(burnRow) {
    super(burnRow);
    const edition = new Edition(burnRow);
    const burn = new Burn(burnRow);
    edition.burns = [burn];
    this.editions = [edition];
    this.setPriceTags();
  }
}

class NotOwnerError extends Error {}

class NotOnSaleError extends Error {}

async function getBurnInfo(editionId, rank, collectorId) {
  const queryBurn = `SELECT ${sqlSnippet.workEditionBurnFields('artwork')}
        ${sqlSnippet.likeCount(collectorId)},
        (SELECT count(*) FROM burn b1
         WHERE b1.edition_id=burn.edition_id) total,
        (SELECT count(*) FROM burn b2
         WHERE b2.edition_id=burn.edition_id
         AND b2.wei_price IS NOT NULL) burnleft,
        ( ${sqlSnippet.artistsForArtwork} ) artists,
        ( ${sqlSnippet.curatorsForArtwork} ) curators,
        ( ${sqlSnippet.tagsForArtwork} ) tags,
        ( ${sqlSnippet.statsForArtwork} ) stats,
        ( ${sqlSnippet.collectorForBurn} ) collector,
        ( ${sqlSnippet.pendingOwnerForBurn} ) pending_owner_addr
      FROM burn, artwork, edition
      LEFT JOIN charity ON edition.charity_id = charity.id
      WHERE burn.edition_id=edition.id
      AND edition.artwork_id = artwork.id
      AND burn.edition_id=?
      AND burn.rank=?`;
  logger.debug(`Getting burn info with ${queryBurn}`);
  const [burnRows] = await sql.query(queryBurn, [editionId, rank]);
  if (burnRows.length === 1) {
    const b = new BurnInfo(burnRows[0]);
    return b;
  }
  throw new NotFoundError(`Burn ${editionId}/${rank} not found`);
}

async function getBurnInfoById(burnId, collectorId) {
  let editionId;
  let rank;
  try {
    ({ editionId, rank } = Burn.fromBurnId(burnId));
  } catch (err) {
    logger.error(`Problem decoding burnId ${burnId} : ${err.stack}`);
    throw new NotFoundError(`Invalid Burn ID : ${burnId}`);
  }
  return getBurnInfo(editionId, rank, collectorId);
}

async function setOwner(burnId, ownerAddr, dns) {
  // Not using collectorSvc to avoid a circular import
  const [rows] = await sql.query(
    `SELECT id FROM collector WHERE eth_addr=${ownerAddr} AND dns=?`,
    [dns],
  );
  if (rows.length !== 0) {
    // nft_id is binary. parameters on query don't work with this.
    const queryBurn = `UPDATE burn
                       SET wei_price=NULL, owner_id=?
                       WHERE nft_id=${burnId}`;
    logger.debug(`Setting burn owner with ${queryBurn}, o=${rows[0].id}`);
    const [res] = await sql.query(queryBurn, [rows[0].id]);
    sql.checkUpdateResult(res, `set owner ${ownerAddr} for ${burnId}`);
  } else {
    const { editionId, rank } = Burn.fromBurnId(burnId);
    // Clean up old owner and price
    const queryBurn = `UPDATE burn
                       SET owner_id=NULL, wei_price=NULL
                       WHERE nft_id=${burnId}`;
    logger.debug(`Clearing burn owner with ${queryBurn}`);
    let [res] = await sql.query(queryBurn);
    sql.checkUpdateResult(res, `clear owner+price for ${burnId}`);
    const queryPO = `INSERT INTO pending_owner (edition_id, rank, eth_addr)
                     VALUES (?, ?, ${ownerAddr})
                     ON DUPLICATE KEY UPDATE eth_addr=${ownerAddr}`;
    logger.debug(`New pending owner for ${burnId} with ${queryPO}`);
    [res] = await sql.query(queryPO, [editionId, rank]);
    sql.checkInsertDupResult(
      res,
      `insert pending owner ${ownerAddr} for ${burnId}`,
    );
  }
}

async function applyPendingOwnership(collectorId, ownerAddr) {
  const queryBurn = `UPDATE burn
                     SET owner_id=?
                     WHERE (edition_id, rank) IN
                     ( SELECT edition_id, rank
                       FROM pending_owner
                       WHERE eth_addr=${ownerAddr})`;
  logger.debug(`Setting burn owner with ${queryBurn}`);
  await sql.query(queryBurn, [collectorId]);
  const queryCleanPO = `DELETE FROM pending_owner
                        WHERE eth_addr=${ownerAddr}`;
  await sql.query(queryCleanPO);
}

async function createOrUpdateBurn(burnId, editionId, rank) {
  const query = `INSERT INTO burn (nft_id, edition_id, rank)
                 VALUES (${burnId}, ?, ?)
                 ON DUPLICATE KEY UPDATE nft_id=${burnId}`;
  logger.debug(`Creating burn with ${query}`);
  const [res] = await sql.query(query, [editionId, rank]);
  sql.checkInsertDupResult(res, `create burn ${burnId}`);
}

async function createBurn(editionId) {
  const [rows] = await sql.query(
    'SELECT IFNULL(MAX(rank), 0) + 1 rank FROM burn WHERE edition_id=?',
    [editionId],
  );
  if (rows.length === 0) {
    throw new TechnicalError(`Unable to assign new rank to ${editionId}`);
  } else if (rows.length > 1) {
    logger.error(`Too many ranks : ${JSON.stringify(rows)}. Use first.`);
  }
  const newRank = rows[0].rank;
  const query = 'INSERT INTO burn (edition_id, rank) VALUES (?, ?)';
  logger.debug(`Creating burn with ${query}, ${editionId}/${newRank}`);
  const [res] = await sql.query(query, [editionId, newRank]);
  sql.checkInsertNoDupResult(res, `create burn ${editionId}/${newRank}`);
  return parseInt(newRank, 10);
}

async function getOwner(burnId) {
  const query = `SELECT owner_id FROM burn WHERE nft_id=${burnId}`;
  logger.debug(`Getting burn owner with ${query}`);
  const [rows] = await sql.query(query);
  if (rows.length === 0) {
    throw new NotFoundError(`No burn found for ${burnId}`);
  } else if (rows.length !== 1) {
    logger.error(`Found too many burns for ${burnId}. Using first`);
  }
  return rows[0].owner_id;
}

async function getOwnerAndPrice(editionId, rank) {
  const query = `SELECT owner_id, wei_price
                 FROM burn WHERE edition_id=? AND rank=?`;
  logger.debug(`Getting burn owner and price with ${query}`);
  const [rows] = await sql.query(query, [editionId, rank]);
  if (rows.length === 0) {
    throw new NotFoundError(`No burn found for ${editionId}/${rank}`);
  } else if (rows.length !== 1) {
    logger.error(`Found too many burns for ${editionId}/${rank}. Using first`);
  }
  const res = { price: rows[0].wei_price, ownerId: rows[0].owner_id };
  if (rows[0].owner_id === null) {
    const [po] = await sql.query(
      'SELECT eth_addr FROM pending_owner WHERE edition_id=? AND rank=?',
      [editionId, rank],
    );
    if (po.length > 0) {
      res.pendingOwner = `0x${po[0].eth_addr.toString('hex')}`;
    }
  }
  return res;
}

async function setPrice(editionId, rank, salePrice) {
  const query = 'UPDATE burn SET wei_price=? WHERE edition_id=? AND rank=?';
  logger.debug(`Setting burn price with ${query}
                and values : ${salePrice}, ${editionId}, ${rank}`);
  const [res] = await sql.query(query, [salePrice, editionId, rank]);
  sql.checkUpdateResult(res, `set price ${salePrice} to ${editionId}/${rank}`);
}

async function onSale(editionId, rank, salePrice, userId) {
  const { ownerId, pendingOwner } = await getOwnerAndPrice(editionId, rank);
  if (ownerId !== userId || (userId === null && pendingOwner !== undefined)) {
    throw new NotOwnerError(`${userId} does not own ${editionId}/${rank}`);
  }
  await setPrice(editionId, rank, salePrice);
  const { price } = await getOwnerAndPrice(editionId, rank);
  return price;
}

async function stopSale(editionId, rank, userId) {
  const { price, ownerId, pendingOwner } = await getOwnerAndPrice(
    editionId,
    rank,
  );
  if (ownerId !== userId || (userId === null && pendingOwner !== undefined)) {
    throw new NotOwnerError(`${userId} does not own ${editionId}/${rank}`);
  }
  if (price === null) {
    throw new NotOnSaleError(`${editionId}/${rank} is not on sale`);
  }
  await setPrice(editionId, rank, null);
}

async function setShowOwner(burnId, userId, showOwner) {
  const ownerId = await getOwner(burnId);
  if (ownerId !== userId) {
    throw new NotOwnerError(`ShowOwner : ${userId} does not own ${burnId}.`);
  }
  const [res] = await sql.query(
    `UPDATE burn SET show_owner=? WHERE nft_id=${burnId}`,
    [showOwner],
  );
  sql.checkUpdateResult(res, `set showowner ${showOwner} on ${burnId}`);
  const [rows] = await sql.query(
    `SELECT show_owner FROM burn WHERE nft_id=${burnId}`,
  );
  if (rows.length === 0) {
    logger.error(`Cannot get showOwner for ${burnId}`);
    throw new NotFoundError(`No burn after vis update for ${burnId}`);
  }
  if (rows.length > 1) {
    logger.error(`More than one showOwner for ${burnId}. Using first.`);
  }
  // Transform to boolean
  return rows[0].show_owner === 1;
}

class MyBurn extends Burn {
  constructor(row) {
    super(row);
    if (row.last_purchase_price) {
      this.purchaseprice = row.last_purchase_price;
    }
    if (row.putonsale_date !== null) {
      this.putonsaletimestamp = row.putonsale_date.getTime() / 1000;
    }
    if (row.device_name) {
      this.devicename = row.device_name;
    }
    if (row.eur_cent_price) {
      this.invoiceurl = assetSvc.invoice(
        `0x${row.transaction_hash.toString('hex')}`,
        row.dns,
      );
    }
    if (row.signed_copy_tx_hash) {
      this.signedcopytxhash = `0x${row.signed_copy_tx_hash.toString('hex')}`;
    }
  }
}

class MyBurnInfo extends ArtworkShort {
  constructor(burnRow) {
    super(burnRow);
    const edition = new Edition(burnRow);
    const burn = new MyBurn(burnRow);
    edition.burns = [burn];
    this.editions = [edition];
  }
}

async function getMyBurns(collectorId) {
  // As long as I am the owner, the last purchase is mine.
  const query = `SELECT artwork_id, artwork.name artwork_name,
        latitude, longitude, birth, edition_id, drop_date, dns,
        nft_id, rank, wei_price, encryption_status, show_owner,
        ( SELECT wei_price FROM burn_purchase
          WHERE burn_purchase.nft_id=burn.nft_id
          ORDER BY transaction_date DESC LIMIT 1) last_purchase_price,
        ( SELECT transaction_hash FROM burn_purchase
          WHERE burn_purchase.nft_id=burn.nft_id
          ORDER BY transaction_date DESC LIMIT 1) transaction_hash,
        ( SELECT eur_cent_price FROM burn_purchase
          WHERE burn_purchase.nft_id=burn.nft_id
          ORDER BY transaction_date DESC LIMIT 1) eur_cent_price,
        ( SELECT tx_hash FROM signed_copy
          WHERE signed_copy.nft_id=burn.nft_id
          AND (status <> 'delivered' OR created > NOW() + INTERVAL 1 MONTH)
          AND collector_id=?
          ORDER BY created DESC LIMIT 1) signed_copy_tx_hash,
         putonsale_date, device_name,
        ( ${sqlSnippet.artistsForArtwork} ) artists
      FROM contract, artwork, burn, edition
      LEFT JOIN charity ON edition.charity_id = charity.id
      WHERE burn.edition_id=edition.id
      AND edition.artwork_id = artwork.id
      AND artwork.contract_id = contract.id
      AND burn.owner_id=?`;
  logger.debug(`Get list of burns owned by ${collectorId} with ${query}`);
  const [rows] = await sql.query(query, [collectorId, collectorId]);
  return rows.map((oneRow) => new MyBurnInfo(oneRow));
}

class NFTExistsError extends Error {}
class RarenessChangeError extends Error {}

async function deleteBurn(editionId, rank) {
  const query = 'SELECT nft_id FROM burn WHERE edition_id=? AND rank=?';
  const [rows] = await sql.query(query, [editionId, rank]);
  if (rows.length === 0) {
    throw new NotFoundError(`No burn for ${editionId}/${rank}: cannot delete.`);
  }
  const [burn] = rows;
  if (burn.nft_id !== null) {
    throw new NFTExistsError(`NFT for ${editionId}/${rank}: cannot delete.`);
  }
  const currentRareness = new Rareness(rank);
  const futureRareness = new Rareness(rank - 1);
  if (currentRareness.rarenesscode !== futureRareness.rarenesscode) {
    throw new RarenessChangeError(
      `Deleting ${editionId}/${rank} would change rareness!`,
    );
  }
  const [res] = await sql.query(
    'DELETE FROM burn WHERE edition_id=? AND rank=?',
    [editionId, rank],
  );
  sql.checkDelete(res, `Delete burn ${editionId}/${rank}`);
  await assetSvc.deleteBurnImgAndAsset(editionId, rank);
}

export default {
  NotOwnerError,
  NotOnSaleError,
  NFTExistsError,
  RarenessChangeError,
  getBurnInfo,
  getBurnInfoById,
  getMyBurns,
  setOwner,
  getOwner,
  createOrUpdateBurn,
  createBurn,
  stopSale,
  onSale,
  setShowOwner,
  applyPendingOwnership,
  deleteBurn,
};
