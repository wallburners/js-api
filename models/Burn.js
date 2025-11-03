import TechnicalError from '../utils/TechnicalError.js';
import { toDualPrice } from '../utils/currency.js';

import imgSvc from '../services/ImgService.js';

class Burn {
  constructor(row, rate) {
    if (row.nft_id !== null) {
      this.id = this.constructor.toBurnId(row.nft_id);
      this.contractaddr = `0x${row.contract_addr.toString('hex')}`;
    }
    if (row.wei_price || row.eur_cent_price) {
      this.status = 'for-sale';
      const dualPrice = toDualPrice(row.wei_price, row.eur_cent_price, rate);
      this.price = dualPrice.wei;
      this.eurcentprice = dualPrice.eurCent;
    } else {
      this.status = 'not-for-sale';
    }
    if (row.drop_date && row.drop_date.getTime() > (new Date()).getTime()) {
      this.status = 'not-for-sale-yet';
    }
    this.rank = row.rank;
    this.showowner = (row.show_owner === 1);
    if (row.collector) {
      [this.collector] = JSON.parse(row.collector);
      this.collector.img = imgSvc.collectorImg(this.collector.id, row.dns);
      if (this.collector.tags === null || this.collector.tags === undefined) {
        this.collector.tags = [];
      } else {
        // Bug in some versions of mariadb
        if (typeof this.collector.tags === 'string') {
          this.collector.tags = JSON.parse(this.collector.tags);
        }
        this.collector.tags = this.collector.tags.map((o) => o.t);
      }
    } else if (row.pending_owner_addr) {
      this.collector = {
        name: `0x${row.pending_owner_addr.toString('hex')}`,
        img: imgSvc.collectorImg(0, row.dns),
      };
    }
  }

  static toBurnId(o1, o2) {
    if (o2 !== undefined) {
      //  Two numbers : editionId and rank.
      const rank = parseInt(o2, 10);
      const editionId = BigInt(o1);
      // eslint-disable-next-line no-bitwise
      const tokenId = (editionId << 32n) + BigInt(rank);
      return `0x${tokenId.toString(16).padStart(64, '0')}`;
    }
    if (typeof o1 === 'number') {
      return `0x${BigInt(o1).toString(16).padStart(64, '0')}`;
    }
    if (o1 instanceof Buffer) {
      return `0x${o1.toString('hex').padStart(64, '0')}`;
    }
    if (typeof o1 === 'string') {
      if (o1.match(/^0x[0-9a-fA-F]*$/)) {
        return `0x${o1.slice(2).padStart(64, '0')}`;
      }
      if (o1.match(/^[0-9]*$/)) {
        return `0x${BigInt(o1).toString(16).padStart(64, '0')}`;
      }
    }
    if (typeof o1 === 'bigint') {
      return `0x${o1.toString(16).padStart(64, '0')}`;
    }
    throw new TechnicalError(
      `Cannot convert ${o1}/${o2} (${typeof o1}/${typeof o2}) to BurnId`,
    );
  }

  static fromBurnId(o) {
    if (typeof o === 'string') {
      if (o.match(/^0x[0-9a-fA-F]*$/)) {
        return {
          editionId: BigInt(o.slice(0, -8)).toString(),
          rank: parseInt(o.slice(-8), 16),
        };
      }
    }
    throw new TechnicalError(`Cannot interpret ${o} (${typeof o}) as BurnId`);
  }
}

export default Burn;
