class Burn {
  constructor(row) {
    if (row.nft_id !== null) {
      this.id = `0x${row.nft_id.toString('hex')}`;
    }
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

export default Burn;
