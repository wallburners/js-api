import sql from '../utils/db.js';
import logger from '../utils/logger.js';

import NotFoundError from '../utils/NotFoundError.js';

import { Artwork } from '../models/Artwork.js';
import Edition from '../models/Edition.js';
import Burn from '../models/Burn.js';

import sqlSnippet from './SQLSnippet.js';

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

async function getBurnInfo(editionId, rank) {
  const queryBurn = `SELECT nft_id, rank, wei_price,
        encryption_status, edition_id, artwork_id,
        artwork.description artwork_description, visible, drop_date,
        artwork.name artwork_name, edition.name edition_name,
        edition.description edition_description, latitude, longitude,
        birth, charity_pct, charity.name charity_name,
        ${sqlSnippet.likeCount},
        (SELECT count(*) FROM burn b1
         WHERE b1.edition_id=burn.edition_id) total,
        (SELECT count(*) FROM burn b2
         WHERE b2.edition_id=burn.edition_id
         AND b2.wei_price IS NOT NULL) burnleft,
        ( ${sqlSnippet.artistsForArtwork} ) artists,
        ( ${sqlSnippet.curatorsForArtwork} ) curators,
        ( ${sqlSnippet.tagsForArtwork} ) tags,
        ( ${sqlSnippet.statsForArtwork} ) stats,
        ( ${sqlSnippet.collectorForBurn} ) collector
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

async function setOwner(burnId, ownerAddr) {
  // nft_id is binary. parameters on query don't work with this.
  const queryBurn = `UPDATE burn
                     SET owner_id=(SELECT id FROM collector
                                   WHERE eth_addr=${ownerAddr}),
                         wei_price=NULL
                     WHERE nft_id=${burnId}`;
  logger.debug(`Setting burn owner with ${queryBurn}`);
  await sql.query(queryBurn);
}

async function createOrUpdateBurn(burnId, editionId, rank) {
  const query = `INSERT INTO burn (nft_id, edition_id, rank)
                 VALUES (${burnId}, ?, ?)
                 ON DUPLICATE KEY UPDATE nft_id=${burnId}`;
  logger.debug(`Creating burn with ${query}`);
  await sql.query(query, [editionId, rank]);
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
  return { price: rows[0].wei_price, ownerId: rows[0].owner_id };
}

async function setPrice(editionId, rank, salePrice) {
  const query = 'UPDATE burn SET wei_price=? WHERE edition_id=? AND rank=?';
  logger.debug(`Setting burn price with ${query}
                and values : ${salePrice}, ${editionId}, ${rank}`);
  await sql.query(query, [salePrice, editionId, rank]);
}

async function onSale(editionId, rank, salePrice, userId) {
  const { ownerId } = await getOwnerAndPrice(editionId, rank);
  if (ownerId !== userId) {
    throw new NotOwnerError(`${userId} does not own ${editionId}/${rank}`);
  }
  await setPrice(editionId, rank, salePrice);
  const { price } = await getOwnerAndPrice(editionId, rank);
  return price;
}

async function stopSale(editionId, rank, userId) {
  const { price, ownerId } = await getOwnerAndPrice(editionId, rank);
  if (ownerId !== userId) {
    throw new NotOwnerError(`${userId} does not own ${editionId}/${rank}`);
  }
  if (price === null) {
    throw new NotOnSaleError(`${editionId}/${rank} is not on sale`);
  }
  await setPrice(editionId, rank, null);
}

async function setVisibility(burnId, userId, visibility) {
  const ownerId = await getOwner(burnId);
  if (ownerId !== userId) {
    throw new NotOwnerError(`Visibility : ${userId} does not own ${burnId}.`);
  }
  const [r] = await sql.query(
    `UPDATE burn SET visible=? WHERE nft_id=${burnId}`,
    [visibility],
  );
  if (r.changedRows !== 1 || r.affectedRows !== 1) {
    logger.warn(
      `Upd ${burnId}, vis=${visibility} : ${r.changedRows}/${r.affectedRows}`,
    );
  }
  const [rows] = await sql.query(
    `SELECT visible FROM burn WHERE nft_id=${burnId}`,
  );
  if (rows.length === 0) {
    logger.error(`Cannot get visibility for ${burnId}`);
    throw new NotFoundError(`No burn after vis update for ${burnId}`);
  }
  if (rows.length > 1) {
    logger.error(`More than one visibility for ${burnId}. Using first.`);
  }
  // Transform to boolean
  return rows[0].visible === 1;
}

export default {
  NotOwnerError,
  NotOnSaleError,
  getBurnInfo,
  setOwner,
  getOwner,
  createOrUpdateBurn,
  stopSale,
  onSale,
  setVisibility,
};
