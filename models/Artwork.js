import BN from 'bn.js';

import web3 from '../utils/web3.js';

import assetSvc from '../services/AssetService.js';

function priceTag(minPriceBN, maxPriceBN) {
  const min = web3.utils.fromWei(minPriceBN);
  if (minPriceBN.eq(maxPriceBN)) {
    return `${min} ETH`;
  }
  return `${min} - ${web3.utils.fromWei(maxPriceBN)} ETH`;
}

class ArtworkCommon {
  constructor(row) {
    this.id = row.artwork_id;
    this.img = assetSvc.artworkImg(row.artwork_id);
    this.name = row.artwork_name;
    this.lat = row.latitude / 10000000;
    this.long = row.longitude / 10000000;
    this.timestamp = row.birth.getTime() / 1000;
    if (row.drop_date !== null) {
      this.droptimestamp = row.drop_date.getTime() / 1000;
    }
    this.likeCount = parseInt(row.like_count, 10);
    this.artists = JSON.parse(row.artists);
    this.artists.forEach((artist) => {
      // eslint-disable-next-line no-param-reassign
      artist.worksCount = parseInt(artist.worksCount, 10);
    });
    if (row.curators === null) {
      this.curators = [];
    } else {
      this.curators = JSON.parse(row.curators);
    }
    if (row.tags === null) {
      this.tags = [];
    } else {
      this.tags = JSON.parse(row.tags);
    }
  }
}

class ArtworkShort extends ArtworkCommon {
  constructor(row) {
    super(row);
    if (row.collectors === null) {
      this.collectors = [];
    } else {
      this.collectors = JSON.parse(row.collectors);
    }
    if (row.visibleCount !== undefined && row.visibleCount !== null) {
      this.visibleCount = row.visibleCount;
    }
    if (row.min_price !== null) {
      // If there is a min, there is a max.
      this.pricetag = priceTag(
        web3.utils.toBN(row.min_price),
        web3.utils.toBN(row.max_price),
      );
    }
  }

  hideInvisibleCollectors(collectorId) {
    this.collectors = this.collectors.filter(
      (coll) => coll.visible === 1 || coll.id === collectorId,
    );
    this.collectors.forEach((collector) => {
      // eslint-disable-next-line no-param-reassign
      delete collector.visible;
    });
  }
}

class Artwork extends ArtworkCommon {
  constructor(row) {
    super(row);
    this.description = JSON.parse(row.artwork_description);
    if (row.stats === null) {
      this.stats = [];
    } else {
      this.stats = JSON.parse(row.stats);
    }
  }

  hideInvisibleCollectors(collectorId) {
    this.editions.forEach((edition) => {
      edition.burns.forEach((burn) => {
        if (burn.collector !== undefined) {
          if (burn.collector.visible === 0
              && burn.collector.id !== collectorId) {
            // eslint-disable-next-line no-param-reassign
            delete burn.collector;
          } else {
            // eslint-disable-next-line no-param-reassign
            delete burn.collector.visible;
          }
        }
      });
    });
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
            editionMinPrice = BN.min(editionMinPrice, price);
            editionMaxPrice = BN.max(editionMaxPrice, price);
          } else {
            editionMinPrice = price;
            editionMaxPrice = price;
          }
          if (artworkMinPrice) {
            artworkMinPrice = BN.min(artworkMinPrice, price);
            artworkMaxPrice = BN.max(artworkMaxPrice, price);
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

export { Artwork, ArtworkShort };
