import { toDualPrice } from '../utils/currency.js';
/**
 *   A given user has a special right to buy a certain edition at a certain
 *  price.
 */
class WhitelistEdition {
  constructor(row, rate) {
    this.whitelistid = row.whitelist_id;
    let dualPrice;
    if (row.edition_id != null) {
      this.editionid = `${row.edition_id}`;
      dualPrice = toDualPrice(
        row.wei_price,
        row.eur_cent_price,
        rate,
      );
    } else {
      dualPrice = toDualPrice(
        row.prereveal_wei_price,
        row.prereveal_eur_cent_price,
        rate,
      );
    }
    this.price = dualPrice.wei;
    this.eurcentprice = dualPrice.eurCent;
  }
}

export default WhitelistEdition;
