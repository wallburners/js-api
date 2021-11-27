class Burn {
  constructor(row) {
    this.id = `0x${row.nft_id.toString('hex')}`;
    if (row.wei_price) {
      this.status = 'for-sale';
      this.price = row.wei_price;
    } else {
      this.status = 'not-for-sale';
    }
    this.rank = row.rank;
    if (row.collector !== null) {
      [this.collector] = JSON.parse(row.collector);
    }
  }
}
module.exports.Burn = Burn;
