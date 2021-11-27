const BN = require('bn.js');

const web3 = require('../utils/web3');

const assetSvc = require('../services/AssetService');

function priceTag(minPriceBN, maxPriceBN) {
  const min = web3.utils.fromWei(minPriceBN);
  if (minPriceBN.eq(maxPriceBN)) {
    return `${min} ETH`;
  }
  return `${min} - ${web3.utils.fromWei(minPriceBN)} ETH`;
}

class ArtworkShort {
  constructor(row) {
    this.id = row.artwork_id;
    this.img = assetSvc.artworkImg(row.artwork_id);
    this.name = row.artwork_name;
    this.lat = row.latitude / 10000000;
    this.long = row.longitude / 10000000;
    this.timestamp = row.birth.getTime() / 1000;
    this.likeCount = row.like_count;
    this.artists = JSON.parse(row.artists);
    if (row.galleries === null) {
      this.galleries = [];
    } else {
      this.galleries = JSON.parse(row.galleries);
    }
    if (row.tags === null) {
      this.tags = [];
    } else {
      this.tags = JSON.parse(row.tags);
    }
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
module.exports.ArtworkShort = ArtworkShort;

class Artwork extends ArtworkShort {
  constructor(row) {
    super(row);
    this.description = JSON.parse(row.artwork_description);
    if (row.stats === null) {
      this.stats = [];
    } else {
      this.stats = JSON.parse(row.stats);
    }
  }
}
module.exports.Artwork = Artwork;
