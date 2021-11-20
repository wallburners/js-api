const sql = require('../utils/db');
const NotFoundError = require('../utils/NotFoundError');
const TechnicalError = require('../utils/TechnicalError');
const logger = require('../utils/logger');
const sqlSnippet = require('./SQLSnippet');

const BurnInfo = function(burnRow) {
  this.id = burnRow.artwork_id;
  this.name = burnRow.artwork_name;
  this.lat = burnRow.latitude / 10000000;
  this.long = burnRow.longitude / 10000000;
  this.description = burnRow.artwork_description;
  this.artists = JSON.parse(burnRow.artists);
  this.collectors = JSON.parse(burnRow.collectors);
  const burn = {};
  burn.id = '0x' + burnRow.nft_id.toString('hex');
  if (burnRow.wei_price) {
    burn.status = 'for-sale';
    burn.price = burnRow.wei_price;
  } else {
    burn.status = 'not-for-sale';
  }
  burn.rank = `${burnRow.rank}/${burnRow.tot}`;
  const edition = {};
  edition.techdetails = burnRow.edition_description;
  edition.total = burnRow.tot;
  edition.burns = [burn];
  this.editions = [edition];
};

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
  try {
    logger.debug(`Getting burn info with ${queryBurn}`);
    const [burnRows] = await sql.query(queryBurn, [editionId, rank]);
    if (burnRows.length) {
      const b = new BurnInfo(burnRows[0]);
      return b;
    } else {
      throw new NotFoundError('Burn not found');
    }
  } catch (err) {
    throw err;
  }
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

module.exports.onSale = async function onSale(editionId, rank, salePrice) {
  const query = `UPDATE burn SET wei_price=? WHERE edition_id=? AND rank=?`;
  logger.debug(`Setting burn sale with ${query}`);
  const [res] = await sql.query(query, [salePrice, editionId, rank]);
  if (res.changedRows !== 1) {
    throw new TechnicalError(
      `Cannot set price ${salePrice} for ${editionId}/${rank}`
    );
  }
  const priceQ = `SELECT wei_price FROM burn WHERE edition_id=? AND rank=?`;
  logger.debug(`Getting burn price with ${priceQ}`);
  const [rows] = await sql.query(priceQ, [editionId, rank]);
  if (rows.length !== 1) {
    logger.error(`Cannot get back price from ${editionId}/${rank}`);
    return salePrice;
  }
  return rows[0].wei_price;
};

module.exports.stopSale = async function stopSale(editionId, rank) {
  const query = `UPDATE burn SET wei_price=NULL WHERE edition_id=? AND rank=?`;
  logger.debug(`Stopping burn sale with ${query}`);
  const [res] = await sql.query(query, [editionId, rank]);
  if (res.changedRows !== 1) {
    throw new TechnicalError(`Cannot stop sale of ${eidtionId}/${rank}`);
  }
};

module.exports.createOrUpdateBurn = async function createOrUpdateBurn(
  burnId,
  editionId,
  rank
) {
  const query = `INSERT INTO burn (nft_id, edition_id, rank)
                 VALUES (${burnId}, ?, ?)
                 ON DUPLICATE KEY UPDATE nft_id=${burnId}`;
  logger.debug(`Creating burn with ${query}`);
  const [res] = await sql.query(query, [editionId, rank]);
};
