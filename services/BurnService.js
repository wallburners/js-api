const sql = require('../utils/db');
const NotFoundError = require('../utils/NotFoundError');
const TechnicalError = require('../utils/TechnicalError');
const web3 = require('../utils/web3');
const logger = require('../utils/logger');

const sqlSnippet = require('./SQLSnippet');
const assetSvc = require('./AssetService');

function priceTag(minPriceBN, maxPriceBN) {
  const min = web3.utils.fromWei(minPriceBN);
  if (minPriceBN.eq(maxPriceBN)) {
    return `${min} ETH`;
  }
  return `${min} - ${web3.utils.fromWei(minPriceBN)} ETH`;
}

class BurnInfo {
  constructor(burnRow) {
    this.id = burnRow.artwork_id;
    this.img = assetSvc.artworkImg(burnRow.artwork_id);
    this.name = burnRow.artwork_name;
    this.lat = burnRow.latitude / 10000000;
    this.long = burnRow.longitude / 10000000;
    this.timestamp = burnRow.birth.getTime() / 1000;
    this.likeCount = burnRow.like_count;
    this.description = JSON.parse(burnRow.artwork_description);
    this.artists = JSON.parse(burnRow.artists);
    if (burnRow.galleries === null) {
      this.galleries = [];
    } else {
      this.galleries = JSON.parse(burnRow.galleries);
    }
    if (burnRow.tags === null) {
      this.tags = [];
    } else {
      this.tags = JSON.parse(burnRow.tags);
    }
    if (burnRow.stats === null) {
      this.stats = [];
    } else {
      this.stats = JSON.parse(burnRow.stats);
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
    if (burnRow.collector !== null) {
      [burn.collector] = JSON.parse(burnRow.collector);
    }
    const edition = {
      id: `${burnRow.edition_id}`,
      img: assetSvc.editionImg(burnRow.edition_id),
      techdetails: JSON.parse(burnRow.edition_description),
      total: burnRow.total,
      left: burnRow.burnleft,
      burns: [burn],
    };
    if (burnRow.charity_pct) {
      edition.charity = {
        percentage: burnRow.charity_pct,
        name: burnRow.charity_name,
      };
    }
    this.editions = [edition];
    this.setPriceTags();
  }

  setPriceTags() {
    let artworkMinPrice;
    let artworkMaxPrice;
    for (let i = 0; i < this.editions.length; i++) {
      const edition = this.editions[i];
      let editionMinPrice;
      let editionMaxPrice;
      for (let j = 0; j < edition.burns.length; j++) {
        const burn = edition.burns[j];
        if (burn.price) {
          const price = web3.utils.toBN(burn.price);
          burn.pricetag = priceTag(price, price);
          if (editionMinPrice) {
            editionMinPrice = price.min(editionMinPrice, price);
            editionMaxPrice = price.max(editionMaxPrice, price);
          } else {
            editionMinPrice = price;
            editionMaxPrice = price;
          }
          if (artworkMinPrice) {
            artworkMinPrice = price.min(artworkMinPrice, price);
            artworkMaxPrice = price.max(artworkMaxPrice, price);
          } else {
            artworkMinPrice = price;
            artworkMaxPrice = price;
          }
        }
      }
      if (editionMinPrice) {
        edition.pricetag = priceTag(editionMinPrice, editionMaxPrice);
      }
    }
    if (artworkMinPrice) {
      this.pricetag = priceTag(artworkMinPrice, artworkMaxPrice);
    }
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
        birth, charity_pct, charity.name charity_name,
        (SELECT count(*) FROM artwork_like
         WHERE artwork_like.artwork_id=artwork.id) like_count,
        (SELECT count(*) FROM burn b1
         WHERE b1.edition_id=burn.edition_id) total,
        (SELECT count(*) FROM burn b2
         WHERE b2.edition_id=burn.edition_id AND b2.owner_id IS NULL) burnleft,
        ( ${sqlSnippet.artistsForArtwork} ) artists,
        ( ${sqlSnippet.galleriesForArtwork} ) galleries,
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
