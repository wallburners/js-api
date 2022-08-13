/**
 *   A given user has a special right to buy a certain edition at a certain
 *  price.
 */
class WhitelistEdition {
  constructor(row) {
    this.whitelistid = row.whitelist_id;
    if (row.edition_id != null) {
      this.editionid = `${row.edition_id}`;
      this.price = row.wei_price;
    } else {
      this.price = row.prereveal_wei_price;
    }
  }
}

export default WhitelistEdition;
