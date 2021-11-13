const assert = require('assert');
const chai = require('chai');
const chaiHttp = require('chai-http');

chai.use(chaiHttp);

const sql = require('../../utils/db');
const web3 = require('../../utils/web3');

const config = require('../../config');

const { ensureWalletCollector } = require('../helpers/setupAccount');

const testConfig = require('../config');

describe('Purchase a burn', () => {
  it('mints a burn and buys it from another account', async () => {
    const seller = (await web3.eth.getAccounts())[0];
    const buyer = (await web3.eth.getAccounts())[1];
    await ensureWalletCollector(seller);
    await ensureWalletCollector(buyer);
    const cnt1 = await web3.WBR.methods.totalSupply().call();
    let [rows] = await sql.query(
      'SELECT IFNULL(MAX(rank), 0) + 1 rank FROM burn WHERE edition_id=2',
    );
    assert.strictEqual(rows.length, 1);
    const newRank = rows[0].rank;
    let mintInvocation = web3.WBR.methods.mint(2, newRank, 2000000000000);
    let gasEstimate = await mintInvocation.estimateGas({ from: seller });
    const mintTx = await mintInvocation.send({
      from: seller, gas: gasEstimate,
    });
    const cnt2 = await web3.WBR.methods.totalSupply().call();
    assert.strictEqual(parseInt(cnt2, 10), parseInt(cnt1, 10) + 1);
    const mintId = mintTx.events.Transfer.returnValues.tokenId;
    const nftId = web3.utils.padLeft(web3.utils.numberToHex(mintId), 64);
    gasEstimate = await web3.WBR.methods.buy(mintId).estimateGas({
      from: buyer, value: 2000000000000,
    });
    const buyTx = await web3.WBR.methods.buy(mintId).send({
      from: buyer, value: 2000000000000, gas: gasEstimate,
    });
    const newOwner = await web3.WBR.methods.ownerOf(mintId).call();
    assert.strictEqual(newOwner, buyer);
    // Wait 200ms to let data propagate through blockchain to DB.
    await new Promise(res => setTimeout(res, 200));
    [rows] = await sql.query(
      `SELECT collector.eth_addr dbOwner, wei_price FROM burn, collector
       WHERE burn.owner_id=collector.id AND nft_id=${nftId}`
    );
    const dbOwner = '0x' + rows[0].dbOwner.toString('hex');
    assert.strictEqual(dbOwner, buyer.toLowerCase());
    assert.strictEqual(rows[0].wei_price, null);
  });
});
