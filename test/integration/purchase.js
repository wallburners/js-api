const assert = require('assert');
const chai = require('chai');
const chaiHttp = require('chai-http');

chai.use(chaiHttp);

const sql = require('../../utils/db');
const web3 = require('../../utils/web3');

const wallburners = require('../../Wallburners.json');

const config = require('../../config');

const testConfig = require('../config');

describe('Purchase a burn', () => {
  it('mints a burn and buys it from another account', async () => {
    const seller = (await web3.eth.getAccounts())[0];
    const buyer = (await web3.eth.getAccounts())[1];
    const WB = new web3.eth.Contract(wallburners.abi, config.eth.WB_address);
    const cnt1 = await WB.methods.totalSupply().call();
    let gasEstimate = await WB.methods.mint(2000000000000).estimateGas({
      from: seller,
    });
    const mintTx = await WB.methods.mint(2000000000000).send({
      from: seller, gas: gasEstimate,
    });
    const cnt2 = await WB.methods.totalSupply().call();
    assert.strictEqual(parseInt(cnt2, 10), parseInt(cnt1, 10) + 1);
    const mintId = mintTx.events.Transfer.returnValues.tokenId;
    const nftId = web3.utils.numberToHex(mintId);
    let [rows] = await sql.query(
      'SELECT IFNULL(MAX(rank), 0) + 1 rank FROM burn WHERE edition_id=2',
    );
    assert.strictEqual(rows.length, 1);
    const newRank = rows[0].rank;
    [rows] = await sql.query(
      `INSERT INTO burn (nft_id, edition_id, rank, wei_price)
       VALUES ( ${nftId}, 2, ?, 2000000000000)`,
      [newRank],
    );
    assert.strictEqual(rows.affectedRows, 1);
    gasEstimate = await WB.methods.buy(mintId).estimateGas({
      from: buyer, value: 2000000000000,
    });
    const buyTx = await WB.methods.buy(mintId).send({
      from: buyer, value: 2000000000000, gas: gasEstimate,
    });
    const newOwner = await WB.methods.ownerOf(mintId).call();
    assert.strictEqual(newOwner, buyer);
  });
});
