const assert = require('assert');
const chai = require('chai');
const chaiHttp = require('chai-http');

chai.use(chaiHttp);

const sql = require('../../utils/db');
const web3 = require('../../utils/web3');

const config = require('../../config');

const { ensureWalletCollector } = require('../helpers/setupAccount');
const login = require('../helpers/login');

const testConfig = require('../config');

describe('Purchase a burn', () => {
  it('mints a burn and buys it from another account', async () => {
    const seller = (await web3.eth.getAccounts())[0];
    const buyer = (await web3.eth.getAccounts())[1];
    const burnOp = await web3.eth.accounts.privateKeyToAccount(
      config.eth.burn_op_private_key_hex
    );
    const BURN_OP_ROLE = await web3.WBR.methods.BURN_OPERATOR_ROLE().call();
    await web3.WBR.methods.grantRole(BURN_OP_ROLE, burnOp.address)
                          .send({from: seller});
    await ensureWalletCollector(seller);
    await ensureWalletCollector(buyer);
    const cnt1 = await web3.WBR.methods.totalSupply().call();
    let [rows] = await sql.query(
      'SELECT IFNULL(MAX(rank), 0) + 1 rank FROM burn WHERE edition_id=2',
    );
    assert.strictEqual(rows.length, 1);
    const newRank = rows[0].rank;
    let mintInvocation = web3.WBR.methods.mint(2, newRank);
    let gasEstimate = await mintInvocation.estimateGas({ from: seller });
    const mintTx = await mintInvocation.send({
      from: seller, gas: gasEstimate,
    });
    const cnt2 = await web3.WBR.methods.totalSupply().call();
    assert.strictEqual(parseInt(cnt2, 10), parseInt(cnt1, 10) + 1);
    const mintId = mintTx.events.Transfer.returnValues.tokenId;
    const burnId = web3.utils.padLeft(web3.utils.numberToHex(mintId), 64);
    const edId = '0x0000000000000002';
    const rankH = web3.utils.padLeft(web3.utils.numberToHex(newRank), 8);
    // Wait 100ms to let data propagate through blockchain to DB.
    await new Promise(res => setTimeout(res, 100));
    await sql.query(
      `UPDATE burn SET wei_price=2000000000000 WHERE edition_id=2 and rank=?`,
      [newRank]
    );

    const {id, authHeader} = await login(buyer);
    const res = await chai.request(testConfig.server)
                                    .get(`/burn/${edId}/${rankH}/purchasetoken`)
                                    .set('Authorization', authHeader);

    const buyCall = web3.WBR.methods.buyAtPrice(
      mintId,
      2000000000000,
      res.body.owner,
      res.body.deadline,
      res.body.signature
    );
    const gas = await buyCall.estimateGas({ from: buyer, value: 2000000000000});
    const buyTx = await buyCall.send({
      from: buyer,
      value: 2000000000000,
      gas: gas
    });
    const newOwner = await web3.WBR.methods.ownerOf(mintId).call();
    assert.strictEqual(newOwner, buyer);
    // Wait 100ms to let data propagate through blockchain to DB.
    await new Promise(res => setTimeout(res, 100));
    [rows] = await sql.query(
      `SELECT collector.eth_addr dbOwner, wei_price FROM burn, collector
       WHERE burn.owner_id=collector.id AND nft_id=${burnId}`
    );
    const dbOwner = '0x' + rows[0].dbOwner.toString('hex');
    assert.strictEqual(dbOwner, buyer.toLowerCase());
    assert.strictEqual(rows[0].wei_price, null);
  });

  it('put a burn on sale and buy it without minting', async () => {
    const contractOwner = (await web3.eth.getAccounts())[0];
    const buyer = (await web3.eth.getAccounts())[1];
    const burnOp = await web3.eth.accounts.privateKeyToAccount(
      config.eth.burn_op_private_key_hex
    );
    const BURN_OP_ROLE = await web3.WBR.methods.BURN_OPERATOR_ROLE().call();
    await web3.WBR.methods.grantRole(BURN_OP_ROLE, burnOp.address)
                          .send({from: contractOwner});
    await ensureWalletCollector(buyer);
    let [rows] = await sql.query(
      'SELECT IFNULL(MAX(rank), 0) + 1 rank FROM burn WHERE edition_id=2',
    );
    assert.strictEqual(rows.length, 1);
    const newRank = rows[0].rank;
    let [res] = await sql.query(
      `INSERT INTO burn (edition_id, rank, wei_price)
       VALUES (2, ?, 2000000000000)`,
      [newRank]
    );
    assert.strictEqual(res.affectedRows, 1);
    const edId = '0x0000000000000002';
    const rankH = web3.utils.padLeft(web3.utils.numberToHex(newRank), 8);

    const {id, authHeader} = await login(buyer);
    res = await chai.request(testConfig.server)
                    .get(`/burn/${edId}/${rankH}/purchasetoken`)
                    .set('Authorization', authHeader);
    assert.strictEqual(res.status, 200);

    const mintId = web3.utils.padLeft(edId + rankH.slice(2), 64);
    const buyCall = web3.WBR.methods.buyAtPrice(
      mintId,
      2000000000000,
      res.body.owner,
      res.body.deadline,
      res.body.signature
    );
    const gas = await buyCall.estimateGas({ from: buyer, value: 2000000000000});
    const buyTx = await buyCall.send({
      from: buyer,
      value: 2000000000000,
      gas: gas
    });
    const newOwner = await web3.WBR.methods.ownerOf(mintId).call();
    assert.strictEqual(newOwner, buyer);
    // Wait 100ms to let data propagate through blockchain to DB.
    await new Promise(res => setTimeout(res, 100));
    [rows] = await sql.query(
      `SELECT collector.eth_addr dbOwner, wei_price FROM burn, collector
       WHERE burn.owner_id=collector.id AND edition_id=2 AND rank=?`,
      [newRank]
    );
    const dbOwner = '0x' + rows[0].dbOwner.toString('hex');
    assert.strictEqual(dbOwner, buyer.toLowerCase());
    assert.strictEqual(rows[0].wei_price, null);
    //  Put it back on sale
    res = await chai.request(testConfig.server)
                    .put(`/burn/${edId}/${rankH}/putonsale`)
                    .set('Authorization', authHeader)
                    .send({price: "4000000000000"});
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.price, "4000000000000");
  });
});
