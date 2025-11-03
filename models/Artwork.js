import { toReadable, toDualPrice } from '../utils/currency.js';

import imgSvc from '../services/ImgService.js';

function pT(price1, price2, multiplier, symbol) {
  const p1BI = BigInt(price1);
  if (price2 !== null && price2 !== undefined) {
    const p2BI = BigInt(price2);
    if (p1BI < p2BI) {
      return `${toReadable(price1, multiplier)} - ${toReadable(price2, multiplier)} ${symbol}`;
    }
    if (p1BI > p2BI) {
      return `${toReadable(price2, multiplier)} - ${toReadable(price1, multiplier)} ${symbol}`;
    }
    // Both are equal
  }
  return `${toReadable(price1, multiplier)} ${symbol}`;
}

function priceTag(symbol, price1, price2) {
  return pT(price1, price2, 18, symbol);
}

function priceTagEuro(price1, price2) {
  return pT(price1, price2, 2, '€');
}

// For BigInt
function min(a, b) {
  return a < b ? a : b;
}
function max(a, b) {
  return a < b ? b : a;
}

class ArtworkCommon {
  constructor(row, rate) {
    this.id = row.artwork_id;
    this.dns = row.dns;
    this.symbol = row.symbol;
    if (row.reveal_date) {
      const tsMilli = row.reveal_date.getTime();
      if (tsMilli > Date.now()) {
        this.revealtimestamp = tsMilli / 1000;
      }
      const dualPrice = toDualPrice(
        row.prereveal_wei_price,
        row.prereveal_eur_cent_price,
        rate,
      );
      this.prerevealprice = dualPrice.wei;
      this.prerevealeurcentprice = dualPrice.eurCent;
      this.pendingburnleft = row.pending_burn_left;
    }
    if (
      this.revealtimestamp === undefined || row.prereveal_show_base_info === 1
    ) {
      this.name = row.artwork_name;
      if (row.latitude || row.longitude) {
        this.lat = row.latitude / 10000000;
        this.long = row.longitude / 10000000;
      }
      if (row.birth !== null && row.birth !== undefined) {
        this.timestamp = row.birth.getTime() / 1000;
      }
    }
    if (row.drop_date !== null) {
      const tsMilli = row.drop_date.getTime();
      if (tsMilli > Date.now()) {
        this.droptimestamp = tsMilli / 1000;
      }
    }
    if (row.like_count !== undefined) {
      this.likecount = parseInt(row.like_count, 10);
    }
    if (row.user_liked !== undefined) {
      this.userliked = parseInt(row.user_liked, 10) > 0;
    }
    if (row.artists === undefined || row.artists === null) {
      this.artists = [];
    } else {
      this.artists = JSON.parse(row.artists);
      this.artists.forEach((artist) => {
        artist.workscount = parseInt(artist.works_count, 10);
        artist.img = imgSvc.artistImg(artist.id, row.dns);
        if (artist.tags === null || artist.tags === undefined) {
          artist.tags = [];
        } else {
          // Bug in some versions of mariadb
          if (typeof artist.tags === 'string') {
            artist.tags = JSON.parse(artist.tags);
          }
          artist.tags = artist.tags.map((o) => o.t);
        }
        delete artist.works_count;
      });
    }
    if (row.curators !== undefined) {
      if (row.curators === null) {
        this.curators = [];
      } else {
        this.curators = JSON.parse(row.curators);
        this.curators.forEach((curator) => {
          if (curator.tags === null || curator.tags === undefined) {
            curator.tags = [];
          } else {
            // Bug in some versions of mariadb
            if (typeof curator.tags === 'string') {
              curator.tags = JSON.parse(curator.tags);
            }
            curator.tags = curator.tags.map((o) => o.t);
          }
        });
      }
    }
    if (row.tags !== undefined) {
      if (row.tags === null) {
        this.tags = [];
      } else {
        this.tags = JSON.parse(row.tags).map((o) => o.t);
      }
    }
  }
}

class ArtworkShort extends ArtworkCommon {
  constructor(row, rate) {
    super(row, rate);
    if (this.revealtimestamp) {
      this.img = imgSvc.unrevealedWorkListImg(row.artwork_id, row.dns);
    } else {
      this.img = imgSvc.workListImg(row.artwork_id, row.dns);
    }
    if (row.collectors !== undefined) {
      if (row.collectors === null) {
        this.collectors = [];
      } else {
        this.collectors = JSON.parse(row.collectors);
        this.collectors.forEach((coll) => {
          if (coll.tags === null || coll.tags === undefined) {
            coll.tags = [];
          } else {
            // Bug in some versions of mariadb
            if (typeof coll.tags === 'string') {
              coll.tags = JSON.parse(coll.tags);
            }
            coll.tags = coll.tags.map((o) => o.t);
          }
        });
      }
    }
    if (row.showOwnerCount) {
      this.showOwnerCount = row.showOwnerCount;
    }
    if (row.sales_info) {
      const salesInfo = JSON.parse(row.sales_info);
      const minDualPrice = toDualPrice(
        salesInfo.min_price,
        salesInfo.min_eur_cent_price,
        rate,
      );
      const maxDualPrice = toDualPrice(
        salesInfo.max_price,
        salesInfo.max_eur_cent_price,
        rate,
      );
      if (minDualPrice.wei !== null) {
        // If there is a min, there is a max.
        this.pricetag = priceTag(
          this.symbol,
          minDualPrice.wei,
          maxDualPrice.wei,
        );
        this.pricetageuro = priceTagEuro(
          minDualPrice.eurCent,
          maxDualPrice.eurCent,
        );
        this.minprice = minDualPrice.wei;
        this.maxprice = maxDualPrice.wei;
      }
      this.total = parseInt(salesInfo.total, 10);
      if (this.revealtimestamp) {
        this.left = parseInt(salesInfo.pending_burn_left, 10);
        this.minprice = this.prerevealprice;
        this.maxprice = this.prerevealprice;
        this.pricetag = priceTag(this.symbol, this.prerevealprice);
        this.pricetageuro = priceTagEuro(this.prerevealeurcentprice);
      } else {
        // Returns SUM(IF()) returns null when no burn but COUNT(*) returns 0
        this.left = parseInt(salesInfo.left ?? '0', 10);
      }
    }
    if (row.in_whitelist !== undefined) {
      this.whitelisted = row.in_whitelist === 1;
    }
    this.editioncount = row.edition_count;
  }

  hideInvisibleCollectors(collectorId) {
    this.collectors = this.collectors.filter(
      (coll) => coll.showowner === 1 || coll.id === collectorId,
    );
    this.collectors.forEach((collector) => {
      // eslint-disable-next-line no-param-reassign
      delete collector.showowner;
    });
    delete this.showOwnerCount;
  }

  // Default name for unrevealed on lists
  present(ln) {
    if (this.revealtimestamp && this.name === undefined) {
      this.name = ln.bestForKey('unrevealedtitle');
    }
  }
}

class Artwork extends ArtworkCommon {
  constructor(row, rate) {
    super(row, rate);
    this.rate = rate;
    this.whitelisted = false;
    if (this.revealtimestamp) {
      this.img = imgSvc.unrevealedWorkImg(row.artwork_id, row.dns);
      this.listimg = imgSvc.unrevealedWorkListImg(row.artwork_id, row.dns);
    } else {
      this.img = imgSvc.workImg(row.artwork_id, row.dns);
      this.listimg = imgSvc.workListImg(row.artwork_id, row.dns);
    }
    if (this.revealtimestamp) {
      this.description = JSON.parse(row.prereveal_description);
    } else {
      this.description = JSON.parse(row.artwork_description);
    }
    if (row.stats !== undefined) {
      if (row.stats === null) {
        this.stats = [];
      } else {
        this.stats = JSON.parse(row.stats);
      }
    }
  }

  hideInvisibleCollectors(collectorId, ln) {
    this.editions.forEach((edition) => {
      edition.burns.forEach((burn) => {
        if (burn.collector !== undefined) {
          if (burn.collector.showowner === 0
              && burn.collector.id !== collectorId) {
            // eslint-disable-next-line no-param-reassign
            burn.collector = {
              name: ln.bestForKey('anonymous'),
              img: imgSvc.collectorImg(0, this.dns),
            };
          } else {
            // eslint-disable-next-line no-param-reassign
            delete burn.collector.showowner;
          }
        }
      });
    });
  }

  applyWhitelist(wlEditionArr) {
    if (wlEditionArr.length === 1
      && wlEditionArr[0].editionid === undefined
      && this.revealtimestamp) {
      // THis is a whitelist for burns to reveal
      delete this.droptimestamp;
      this.whitelisted = true;
      const dualPrice = toDualPrice(
        wlEditionArr[0].price,
        wlEditionArr[0].eurcentprice,
      );
      this.prerevealprice = dualPrice.wei;
      this.prerevealeurcentprice = dualPrice.eurCent;
    } else {
      const wlByEdition = {};
      wlEditionArr.forEach((wl) => {
        if (wl.editionid) {
          wlByEdition[wl.editionid] = wl;
        }
      });
      for (let i = 0; i < this.editions.length; i++) {
        const edition = this.editions[i];
        if (wlByEdition[edition.id]) {
          delete this.droptimestamp;
          this.whitelisted = true;
          for (let j = 0; j < edition.burns.length; j++) {
            const burn = edition.burns[j];
            // Whitelists price apply only to first sale
            if (burn.collector === undefined) {
              burn.status = 'for-sale';
              // Whitelist changes the availability is rare cases.
              if (burn.price === null || burn.price === undefined) {
                edition.left += 1;
              }
              burn.price = wlByEdition[edition.id].price;
              burn.eurcentprice = wlByEdition[edition.id].eurcentprice;
              burn.whitelisted = true;
            } else if (burn.price !== null && burn.price !== undefined) {
              // Current owner is reselling, do not change price
              burn.status = 'for-sale';
            }
            //  But it still takes you to be part of WL to see it
            // before drop date.
          }
        } else {
          for (let j = 0; j < edition.burns.length; j++) {
            edition.burns[j].whitelisted = false;
          }
        }
      }
    }
  }

  setTotalAndLeft() {
    if (this.pendingburnleft !== undefined) {
      let total = 0;
      this.editions.forEach((e) => {
        total += e.total;
        delete e.left;
      });
      this.total = total;
      this.left = this.pendingburnleft;
      delete this.pendingburnleft;
    }
  }

  setPriceTags() {
    this.setTotalAndLeft();
    if (this.prerevealprice !== null && this.prerevealprice !== undefined) {
      const pTag = priceTag(this.symbol, this.prerevealprice);
      this.pricetag = pTag;
      const pTagEuro = priceTagEuro(this.prerevealeurcentprice);
      this.pricetageuro = pTagEuro;
      this.editions.forEach((e) => {
        e.pricetag = pTag;
        e.pricetageuro = pTagEuro;
      });
      return;
    }
    let artworkMinPrice;
    let artworkMinEurCentPrice;
    let artworkMaxPrice;
    let artworkMaxEurCentPrice;
    for (let i = 0; i < this.editions.length; i++) {
      const edition = this.editions[i];
      let editionMinPrice;
      let editionMinEurCentPrice;
      let editionMaxPrice;
      let editionMaxEurCentPrice;
      for (let j = 0; j < edition.burns.length; j++) {
        const burn = edition.burns[j];
        if (burn.price !== null && burn.price !== undefined) {
          const price = BigInt(burn.price);
          const { eurcentprice } = burn;
          burn.pricetag = priceTag(this.symbol, price);
          burn.pricetageuro = priceTagEuro(eurcentprice);
          if (editionMinPrice !== undefined) {
            editionMinPrice = min(editionMinPrice, price);
            editionMinEurCentPrice = min(editionMinEurCentPrice, eurcentprice);
            editionMaxPrice = max(editionMaxPrice, price);
            editionMaxEurCentPrice = max(editionMaxEurCentPrice, eurcentprice);
          } else {
            editionMinPrice = price;
            editionMinEurCentPrice = eurcentprice;
            editionMaxPrice = price;
            editionMaxEurCentPrice = eurcentprice;
          }
          if (artworkMinPrice !== undefined) {
            artworkMinPrice = min(artworkMinPrice, price);
            artworkMinEurCentPrice = min(artworkMinEurCentPrice, eurcentprice);
            artworkMaxPrice = max(artworkMaxPrice, price);
            artworkMaxEurCentPrice = max(artworkMaxEurCentPrice, eurcentprice);
          } else {
            artworkMinPrice = price;
            artworkMinEurCentPrice = eurcentprice;
            artworkMaxPrice = price;
            artworkMaxEurCentPrice = eurcentprice;
          }
        }
      }
      if (editionMinPrice !== undefined) {
        edition.pricetag = priceTag(
          this.symbol,
          editionMinPrice,
          editionMaxPrice,
        );
        edition.pricetageuro = priceTagEuro(
          editionMinEurCentPrice,
          editionMaxEurCentPrice,
        );
      }
    }
    if (artworkMinPrice !== undefined) {
      this.pricetag = priceTag(
        this.symbol,
        artworkMinPrice,
        artworkMaxPrice,
      );
      this.pricetageuro = priceTagEuro(
        artworkMinEurCentPrice,
        artworkMaxEurCentPrice,
      );
    }
  }
}

export {
  Artwork,
  ArtworkShort,
  priceTag,
  priceTagEuro,
};
