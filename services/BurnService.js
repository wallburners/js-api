const sql = require('../utils/db');
const NotFoundError = require('../utils/NotFoundError');
const TechnicalError = require('../utils/TechnicalError');
const logger = require('../utils/logger');
const sqlSnippet = require('./SQLSnippet');

class BurnInfo {
  constructor(burnRow) {
    this.id = burnRow.artwork_id;
    this.name = burnRow.artwork_name;
    this.lat = burnRow.latitude / 10000000;
    this.long = burnRow.longitude / 10000000;
    this.description = JSON.parse(burnRow.artwork_description);
    this.artists = JSON.parse(burnRow.artists);
    if (burnRow.collectors === null) {
      this.collectors = [];
    } else {
      this.collectors = JSON.parse(burnRow.collectors);
    }
    const burn = {};
    burn.id = `0x${burnRow.nft_id.toString('hex')}`;
    if (burnRow.wei_price) {
      burn.status = 'for-sale';
      burn.price = burnRow.wei_price;
    } else {
      burn.status = 'not-for-sale';
    }
    burn.rank = burnRow.rank;
    const edition = {
      id: `${burnRow.edition_id}`,
      techdetails: JSON.parse(burnRow.edition_description),
      total: burnRow.tot,
      burns: [burn],
    };
    this.editions = [edition];
  }
}

class NotOwnerError extends Error {}
module.exports.NotOwnerError = NotOwnerError;

class NotOnSaleError extends Error {}
module.exports.NotOnSaleError = NotOnSaleError;

module.exports.getBurnInfo = async function getBurnInfo(editionId, rank) {
  const queryBurn = `SELECT nft_id, rank, wei_price,
        encryption_status, edition_id, artwork_id,
        artwork.description artwork_description, visible,
        artwork.name artwork_name,
        edition.description edition_description, latitude, longitude,
        birth,
        (SELECT count(*) FROM burn b1 WHERE b1.edition_id=burn.edition_id) tot,
        ( ${sqlSnippet.artistsForBurn} ) artists,
        ( ${sqlSnippet.collectorForBurn} ) collectors
      FROM burn, edition, artwork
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
};

module.exports.setOwner = async function setOwner(burnId, ownerAddr) {
  // nft_id is binary. parameters on query don't work with this.
  const queryBurn = `UPDATE burn
                     SET owner_id=(SELECT id FROM collector
                                               WHERE eth_addr=${ownerAddr}),
                         wei_price=NULL
                     WHERE nft_id=${burnId}`;
  logger.debug(`Setting burn owner with ${queryBurn}`);
  const [res] = await sql.query(queryBurn);
  if (res.changedRows !== 1) {
    throw new TechnicalError(`Cannot set owner ${ownerAddr} for ${burnId}`);
  }
};

module.exports.createOrUpdateBurn = async function createOrUpdateBurn(
  burnId,
  editionId,
  rank,
) {
  const query = `INSERT INTO burn (nft_id, edition_id, rank)
                 VALUES (${burnId}, ?, ?)
                 ON DUPLICATE KEY UPDATE nft_id=${burnId}`;
  logger.debug(`Creating burn with ${query}`);
  await sql.query(query, [editionId, rank]);
};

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
  const [res] = await sql.query(query, [salePrice, editionId, rank]);
  if (res.changedRows !== 1) {
    throw new TechnicalError(
      `Cannot set price ${salePrice} for ${editionId}/${rank}`,
    );
  }
}

module.exports.onSale = async function onSale(
  editionId,
  rank,
  salePrice,
  userId,
) {
  const { ownerId } = await getOwnerAndPrice(editionId, rank);
  if (ownerId !== userId) {
    throw new NotOwnerError(`${userId} does not own ${editionId}/${rank}`);
  }
  await setPrice(editionId, rank, salePrice);
  const { price } = await getOwnerAndPrice(editionId, rank);
  return price;
};

module.exports.stopSale = async function stopSale(editionId, rank, userId) {
  const { price, ownerId } = await getOwnerAndPrice(editionId, rank);
  if (ownerId !== userId) {
    throw new NotOwnerError(`${userId} does not own ${editionId}/${rank}`);
  }
  if (price === null) {
    throw new NotOnSaleError(`${editionId}/${rank} is not on sale`);
  }
  await setPrice(editionId, rank, null);
};
