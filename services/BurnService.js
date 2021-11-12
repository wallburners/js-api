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
  const burn = {};
  burn.id = '0x' + burnRow.nft_id.toString('hex');
  if (burnRow.wei_price) {
    if (burnRow.transaction_id) {
      burn.status = 'sale-in-progress';
    } else {
      burn.status = 'for-sale';
      burn.price = burnRow.wei_price;
    }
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

module.exports.getBurnInfo = async function getBurnInfo(burnId) {
  // nft_id is binary. parameters on query don't work with this.
  const queryBurn = `SELECT nft_id, rank, wei_price,
        transaction_id, encryption_status, edition_id, artwork_id,
        artwork.description artwork_description, visible,
        artwork.name artwork_name,
        edition.description edition_description, latitude, longitude,
        birt,
        (SELECT count(*) FROM burn b1 WHERE b1.edition_id=burn.edition_id) tot,
        ( ${sqlSnippet.artist} ) artists
      FROM burn, edition, artwork
      WHERE burn.edition_id=edition.id
      AND edition.artwork_id = artwork.id
      AND nft_id = ${burnId}`;
  try {
    logger.debug(`Getting burn info with ${queryBurn}`);
    const [burnRows] = await sql.query(queryBurn);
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
  const queryBurn = `UPDATE burn SET owner_id=(SELECT id FROM collector
                                               WHERE eth_addr=${ownerAddr})
                     WHERE nft_id=${burnId}`;
  try {
    logger.debug(`Setting burn info with ${queryBurn}`);
    const [res] = await sql.query(queryBurn);
    if (res.affectedRows !== 1) {
      throw new TechnicalError(`Cannot set owner ${ownerAddr} for ${burnId}`);
    }
  } catch (err) {
    throw err;
  }
};
