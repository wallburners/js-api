import assert from 'assert';
import fetch from 'node-fetch';

import sql from '../../utils/db.js';
import web3 from '../../utils/web3.js';

import config from '../../config.js';

import ensureWalletCollector from '../helpers/setupAccount.js';
import createBurnForAccount from '../helpers/createBurnForAccount.js';
import login from '../helpers/login.js';

import testConfig from '../config.js';

describe('Purchase a burn', () => {
  it('mints a burn and buys it from another account', async () => {
    const seller = (await web3.eth.getAccounts())[0];
    const buyer = (await web3.eth.getAccounts())[1];
    const burnOp = await web3.eth.accounts.privateKeyToAccount(
      config.eth.burn_op_private_key_hex,
    );
    const BURN_OP_ROLE = await web3.WBR.methods.BURN_OPERATOR_ROLE().call();
    await web3.WBR.methods.grantRole(BURN_OP_ROLE, burnOp.address).send({
      from: seller,
    });
    await ensureWalletCollector(seller);
    await ensureWalletCollector(buyer);
    const cnt1 = await web3.WBR.methods.totalSupply().call();
    let [rows] = await sql.query(
      'SELECT IFNULL(MAX(rank), 0) + 1 rank FROM burn WHERE edition_id=2',
    );
    assert.strictEqual(rows.length, 1);
    const newRank = rows[0].rank;
    const mintInvocation = web3.WBR.methods.mint(2, newRank);
    let gasEstimate = await mintInvocation.estimateGas({ from: seller });
    await mintInvocation.send({ from: seller, gas: gasEstimate });
    const cnt2 = await web3.WBR.methods.totalSupply().call();
    assert.strictEqual(parseInt(cnt2, 10), parseInt(cnt1, 10) + 1);
    // Wait 100ms to let data propagate through blockchain to DB.
    await new Promise((res) => setTimeout(res, 100));
    await sql.query(
      'UPDATE burn SET wei_price=2000000000000 WHERE edition_id=2 and rank=?',
      [newRank],
    );

    const { authHeader } = await login(buyer);
    const res = await fetch(
      `${testConfig.server}/burn/2/${newRank}/purchasetoken`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const {
      tokenId, owner, deadline, signature,
    } = await res.json();
    const buyCall = web3.WBR.methods.buyAtPrice(
      tokenId,
      2000000000000,
      owner,
      deadline,
      signature,
    );
    gasEstimate = await buyCall.estimateGas({
      from: buyer,
      value: 2000000000000,
    });
    await buyCall.send({ from: buyer, value: 2000000000000, gas: gasEstimate });
    const newOwner = await web3.WBR.methods.ownerOf(tokenId).call();
    assert.strictEqual(newOwner, buyer);
    // Wait 100ms to let data propagate through blockchain to DB.
    await new Promise((resolve) => setTimeout(resolve, 100));
    [rows] = await sql.query(
      `SELECT collector.eth_addr dbOwner, wei_price FROM burn, collector
       WHERE burn.owner_id=collector.id AND nft_id=${tokenId}`,
    );
    const dbOwner = `0x${rows[0].dbOwner.toString('hex')}`;
    assert.strictEqual(dbOwner, buyer.toLowerCase());
    assert.strictEqual(rows[0].wei_price, null);
  });

  it('buy a burn not on sale', async () => {
    const buyer = (await web3.eth.getAccounts())[1];
    await ensureWalletCollector(buyer);
    const [rows] = await sql.query(
      'SELECT IFNULL(MAX(rank), 0) + 1 rank FROM burn WHERE edition_id=2',
    );
    assert.strictEqual(rows.length, 1);
    const newRank = rows[0].rank;
    let [res] = await sql.query(
      'INSERT INTO burn (edition_id, rank) VALUES (2, ?)',
      [newRank],
    );
    assert.strictEqual(res.affectedRows, 1);

    const { authHeader } = await login(buyer);
    res = await fetch(
      `${testConfig.server}/burn/2/${newRank}/purchasetoken`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 409);
    const body = await res.json();
    assert.strictEqual(body[0].message, `Burn 2/${newRank} is not for sale.`);
  });

  it('buy a non-existing burn', async () => {
    const buyer = (await web3.eth.getAccounts())[1];
    const { authHeader } = await login(buyer);
    const res = await fetch(
      `${testConfig.server}/burn/2/404/purchasetoken`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 404);
    const body = await res.json();
    assert.strictEqual(body[0].message, 'No burn for 2/404');
  });

  it('put a burn on sale and buy it without minting', async () => {
    const contractOwner = (await web3.eth.getAccounts())[0];
    const buyer = (await web3.eth.getAccounts())[1];
    const burnOp = await web3.eth.accounts.privateKeyToAccount(
      config.eth.burn_op_private_key_hex,
    );
    const BURN_OP_ROLE = await web3.WBR.methods.BURN_OPERATOR_ROLE().call();
    await web3.WBR.methods.grantRole(BURN_OP_ROLE, burnOp.address).send({
      from: contractOwner,
    });
    await ensureWalletCollector(buyer);
    let [rows] = await sql.query(
      'SELECT IFNULL(MAX(rank), 0) + 1 rank FROM burn WHERE edition_id=2',
    );
    assert.strictEqual(rows.length, 1);
    const newRank = rows[0].rank;
    let [res] = await sql.query(
      `INSERT INTO burn (edition_id, rank, wei_price)
       VALUES (2, ?, 2000000000000)`,
      [newRank],
    );
    assert.strictEqual(res.affectedRows, 1);

    const { authHeader } = await login(buyer);
    res = await fetch(
      `${testConfig.server}/burn/2/${newRank}/purchasetoken`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);

    const {
      tokenId, owner, deadline, signature,
    } = await res.json();
    const buyCall = web3.WBR.methods.buyAtPrice(
      tokenId,
      2000000000000,
      owner,
      deadline,
      signature,
    );
    const gasEstimate = await buyCall.estimateGas({
      from: buyer,
      value: 2000000000000,
    });
    await buyCall.send({ from: buyer, value: 2000000000000, gas: gasEstimate });
    const newOwner = await web3.WBR.methods.ownerOf(tokenId).call();
    assert.strictEqual(newOwner, buyer);
    // Wait 100ms to let data propagate through blockchain to DB.
    await new Promise((resolve) => setTimeout(resolve, 100));
    [rows] = await sql.query(
      `SELECT collector.eth_addr dbOwner, wei_price FROM burn, collector
       WHERE burn.owner_id=collector.id AND edition_id=2 AND rank=?`,
      [newRank],
    );
    const dbOwner = `0x${rows[0].dbOwner.toString('hex')}`;
    assert.strictEqual(dbOwner, buyer.toLowerCase());
    assert.strictEqual(rows[0].wei_price, null);
    //  Put it back on sale
    res = await fetch(`${testConfig.server}/burn/2/${newRank}/putonsale`, {
      method: 'put',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ price: '4000000000000' }),
    });
    assert.strictEqual(res.status, 200);
    let body = await res.json();
    assert.strictEqual(body.price, '4000000000000');
    //  Stop sale
    res = await fetch(`${testConfig.server}/burn/2/${newRank}/stopsale`, {
      method: 'put',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    //  Put it back on sale
    res = await fetch(`${testConfig.server}/burn/2/${newRank}/putonsale`, {
      method: 'put',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ price: '4000000000000' }),
    });
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.price, '4000000000000');
  });

  it('Burn owned by someone, put on sale and purchase', async () => {
    const [, , owner, buyer] = await web3.eth.getAccounts();
    const { editionId, newRank } = await createBurnForAccount(owner);
    const { authHeader: authHeaderOwner } = await login(owner);
    let res = await fetch(
      `${testConfig.server}/burn/${editionId}/${newRank}/putonsale`,
      {
        method: 'put',
        headers: {
          Authorization: authHeaderOwner,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ price: '4000000000000' }),
      },
    );
    assert.strictEqual(res.status, 200);
    const { authHeader: authHeaderBuyer } = await login(buyer);
    res = await fetch(
      `${testConfig.server}/burn/${editionId}/${newRank}/purchasetoken`,
      { headers: { Authorization: authHeaderBuyer } },
    );
    assert.strictEqual(res.status, 200);
    const { deadline, signature } = await res.json();
    assert.match(signature, /0x[0-9a-fA-F]*/);
    assert.ok(deadline > (new Date()).getTime());
  });
});
