import assert from 'assert';
import fetch from 'node-fetch';

import sql from '../../utils/db.js';

import buySvc from '../../services/BuyService.js';
import contractSvc from '../../services/ContractService.js';

import ensureWalletCollector from '../helpers/setupAccount.js';
import createBurnForAccount from '../helpers/createBurnForAccount.js';
import createBurnToReveal from '../helpers/createBurnToReveal.js';
import { login } from '../helpers/login.js';

import testConfig from '../config.js';

const wbrCI = await contractSvc.getContractByDns('wallburners.art');
const wbrC = await wbrCI.smartContract();
const accounts = await wbrC.getAccounts();

describe('Purchase a burn', () => {
  it('mints a burn and buys it from another account', async () => {
    const [, , seller, buyer] = accounts;
    const buyerId = await ensureWalletCollector(buyer);
    const sellerId = await ensureWalletCollector(seller);
    const { tokenId, editionId, newRank } = await createBurnForAccount(seller);
    const contractInfo = await contractSvc.getContractByEdition(editionId);
    const contract = await contractInfo.smartContract();
    const contractMethods = contract.methods;
    await sql.query(
      'UPDATE burn SET wei_price=2000000000000 WHERE edition_id=? and rank=?',
      [editionId, newRank],
    );

    const { authHeader } = await login(buyer);
    const res = await fetch(
      `${testConfig.server}/burn/${editionId}/${newRank}/purchasetoken`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const {
      tokenId: burnId,
      price,
      whitelisted,
      params,
    } = await res.json();
    assert.strictEqual(tokenId, burnId);
    assert.strictEqual(params[0], burnId);
    assert.strictEqual(params[1], '2000000000000');
    assert.strictEqual(params[1], price);
    assert.strictEqual(params[2], seller);
    assert.strictEqual(params[4], '100000000000');
    assert.strictEqual(whitelisted, false);
    const buyCall = contractMethods.buyAtPrice(...params);
    const gasEstimate = await buyCall.estimateGas({
      from: buyer,
      value: 2000000000000,
    });
    const tx = await buyCall.send({
      from: buyer,
      value: 2000000000000,
      gas: gasEstimate,
    });
    const newOwner = await contractMethods.ownerOf(tokenId).call();
    assert.strictEqual(newOwner, buyer);
    let rows = { length: 0 };
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT collector.eth_addr dbOwner, wei_price FROM burn, collector
         WHERE burn.owner_id=collector.id AND nft_id=${tokenId}
         AND wei_price IS NULL`,
      );
    }
    const dbOwner = `0x${rows[0].dbOwner.toString('hex')}`;
    assert.strictEqual(dbOwner, buyer.toLowerCase());
    assert.strictEqual(rows[0].wei_price, null);
    rows = { length: 0 };
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT transaction_hash, seller_id, buyer_id, transaction_date,
                price, currency
         FROM burn_purchase WHERE nft_id = ${tokenId}
         ORDER BY transaction_date DESC LIMIT 1`,
      );
    }
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(
      rows[0].transaction_hash.toString('hex'),
      tx.transactionHash.slice(2),
    );
    assert.strictEqual(rows[0].seller_id, sellerId);
    assert.strictEqual(rows[0].buyer_id, buyerId);
    assert.ok(
      (rows[0].transaction_date - Date.now()) < 2000,
      'Tx registered >2s ago',
    );
    assert.strictEqual(rows[0].price, '2000000000000');
    assert.strictEqual(rows[0].currency, 'ETH');
  }).timeout(6000);

  it('buy a burn not on sale', async () => {
    const buyer = accounts[1];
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

  it('buy a burn before and after its drop date', async () => {
    const buyer = accounts[1];
    const { authHeader } = await login(buyer);
    const [rows] = await sql.query(
      'SELECT IFNULL(MAX(rank), 0) + 1 rank FROM burn WHERE edition_id=2',
    );
    assert.strictEqual(rows.length, 1);
    const newRank = rows[0].rank;
    let [res] = await sql.query(
      'INSERT INTO burn (edition_id, rank, wei_price) VALUES (2, ?, 2000000)',
      [newRank],
    );
    assert.strictEqual(res.affectedRows, 1);
    // Fail before drop date
    [res] = await sql.query(
      'UPDATE artwork SET drop_date = NOW() + INTERVAL 20 SECOND WHERE id=2',
    );
    assert.strictEqual(res.changedRows, 1);
    res = await fetch(
      `${testConfig.server}/burn/2/${newRank}/purchasetoken`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 409);
    const body = await res.json();
    assert.strictEqual(body[0].message, `Burn 2/${newRank} is not for sale.`);
    // Succeeds after drop date
    [res] = await sql.query(
      'UPDATE artwork SET drop_date = NOW() - INTERVAL 20 SECOND WHERE id=2',
    );
    assert.strictEqual(res.changedRows, 1);
    res = await fetch(
      `${testConfig.server}/burn/2/${newRank}/purchasetoken`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    // Restore test data
    [res] = await sql.query(
      'UPDATE artwork SET drop_date = NULL WHERE id=2',
    );
    assert.strictEqual(res.affectedRows, 1);
  });

  it('buy a non-existing burn', async () => {
    const buyer = accounts[1];
    const { authHeader } = await login(buyer);
    const res = await fetch(
      `${testConfig.server}/burn/2/404404/purchasetoken`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 404);
    const body = await res.json();
    assert.strictEqual(body[0].message, 'No burn for 2/404404');
  });

  it('put a burn on sale and buy it without minting', async () => {
    const [, buyer] = accounts;
    const buyerId = await ensureWalletCollector(buyer);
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

    const { params } = await res.json();
    const tokenId = params[0];
    const contractInfo = await contractSvc.getContractByDns('wallburners.art');
    const contract = await contractInfo.smartContract();
    const buyCall = contract.methods.buyAtPrice(...params);
    const gasEstimate = await buyCall.estimateGas({
      from: buyer,
      value: 2000000000000,
    });
    const tx = await buyCall.send({
      from: buyer,
      value: 2000000000000,
      gas: gasEstimate,
    });
    const newOwner = await contract.methods.ownerOf(tokenId).call();
    assert.strictEqual(newOwner, buyer);
    // Wait to let data propagate through blockchain to DB.
    rows = { length: 0 };
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT collector.eth_addr dbOwner, wei_price FROM burn, collector
         WHERE burn.owner_id=collector.id AND nft_id=${tokenId}
         AND wei_price IS NULL`,
      );
    }
    [rows] = await sql.query(
      `SELECT collector.eth_addr dbOwner, wei_price FROM burn, collector
       WHERE burn.owner_id=collector.id AND edition_id=2 AND rank=?`,
      [newRank],
    );
    const dbOwner = `0x${rows[0].dbOwner.toString('hex')}`;
    assert.strictEqual(dbOwner, buyer.toLowerCase());
    assert.strictEqual(rows[0].wei_price, null);
    rows = { length: 0 };
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT transaction_hash, seller_id, buyer_id, transaction_date,
                price, currency
         FROM burn_purchase WHERE nft_id = ${tokenId}
         ORDER BY transaction_date DESC LIMIT 1`,
      );
    }
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].seller_id, null);
    assert.strictEqual(rows[0].buyer_id, buyerId);
    assert.ok(
      (rows[0].transaction_date - Date.now()) < 2000,
      'Tx registered >2s ago',
    );
    assert.strictEqual(rows[0].price, '2000000000000');
    assert.strictEqual(rows[0].currency, 'ETH');
    //  Set ETH <-> EUR rate
    const dbHash = rows[0].transaction_hash.toString('hex');
    assert.strictEqual(dbHash, tx.transactionHash.slice(2));
    await buySvc.invoice('ethereum', tx.transactionHash);
    [rows] = await sql.query(
      `SELECT invoice_id
       FROM burn_purchase WHERE nft_id = ${tokenId}
       ORDER BY transaction_date DESC LIMIT 1`,
    );
    assert.strictEqual(rows.length, 1);
    res = await fetch(`${testConfig.server}/myburns`, {
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    let body = await res.json();
    const [purchasedBurn] = body.works.filter(
      (a) => a.editions[0].burns[0].id === tokenId,
    );
    const invoiceIdStr = rows[0].invoice_id.toString().padStart(7, '0');
    assert.strictEqual(
      purchasedBurn.editions[0].burns[0].invoiceurl,
      `https://wallburners.art/invoices/wallburners.art/${invoiceIdStr}.pdf`,
    );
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
  }).timeout(4000);

  it('free mint (buy at 0)', async () => {
    const [, buyer] = accounts;
    const buyerId = await ensureWalletCollector(buyer);
    let [rows] = await sql.query(
      'SELECT IFNULL(MAX(rank), 0) + 1 rank FROM burn WHERE edition_id=2',
    );
    assert.strictEqual(rows.length, 1);
    const newRank = rows[0].rank;
    let [res] = await sql.query(
      `INSERT INTO burn (edition_id, rank, wei_price)
       VALUES (2, ?, 0)`,
      [newRank],
    );
    assert.strictEqual(res.affectedRows, 1);

    const { authHeader } = await login(buyer);
    res = await fetch(
      `${testConfig.server}/burn/2/${newRank}/purchasetoken`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);

    const { params } = await res.json();
    const tokenId = params[0];
    const contractInfo = await contractSvc.getContractByDns('wallburners.art');
    const contract = await contractInfo.smartContract();
    const buyCall = contract.methods.buyAtPrice(...params);
    const gasEstimate = await buyCall.estimateGas({ from: buyer, value: 0 });
    await buyCall.send({ from: buyer, value: 0, gas: gasEstimate });
    const newOwner = await contract.methods.ownerOf(tokenId).call();
    assert.strictEqual(newOwner, buyer);
    // Wait to let data propagate through blockchain to DB.
    rows = { length: 0 };
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT collector.eth_addr dbOwner, wei_price FROM burn, collector
         WHERE burn.owner_id=collector.id AND nft_id=${tokenId}
         AND wei_price IS NULL`,
      );
    }
    [rows] = await sql.query(
      `SELECT collector.eth_addr dbOwner, wei_price FROM burn, collector
       WHERE burn.owner_id=collector.id AND edition_id=2 AND rank=?`,
      [newRank],
    );
    const dbOwner = `0x${rows[0].dbOwner.toString('hex')}`;
    assert.strictEqual(dbOwner, buyer.toLowerCase());
    assert.strictEqual(rows[0].wei_price, null);
    rows = { length: 0 };
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT transaction_hash, seller_id, buyer_id, transaction_date,
                price, currency
         FROM burn_purchase WHERE nft_id = ${tokenId}
         ORDER BY transaction_date DESC LIMIT 1`,
      );
    }
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].seller_id, null);
    assert.strictEqual(rows[0].buyer_id, buyerId);
    assert.ok(
      (rows[0].transaction_date - Date.now()) < 2000,
      'Tx registered >2s ago',
    );
    assert.strictEqual(rows[0].price, '0');
    assert.strictEqual(rows[0].currency, 'ETH');
  });

  it('Burn owned by someone, put on sale and purchase', async () => {
    const [, , owner, buyer, anotherBuyer] = accounts;
    const { authHeader: authHeaderOwner } = await login(owner);
    const { editionId, newRank } = await createBurnForAccount(owner);
    const contractInfo = await contractSvc.getContractByEdition(editionId);
    const contract = await contractInfo.smartContract();
    const contractMethods = contract.methods;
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
    const { params, pricetag, whitelisted } = await res.json();
    assert.strictEqual(pricetag, '0.000004 ETH');
    assert.strictEqual(whitelisted, false);
    const [tokenId, , , deadline, cutAmount, , signature] = params;
    assert.match(signature, /0x[0-9a-fA-F]*/);
    assert.ok(deadline > (new Date()).getTime());
    assert.strictEqual(cutAmount, '200000000000');
    const buyCall = contractMethods.buyAtPrice(...params);
    const gasEstimate = await buyCall.estimateGas({
      from: buyer,
      value: 4000000000000,
    });
    await buyCall.send({
      from: buyer,
      value: 4000000000000,
      gas: gasEstimate,
    });
    const newOwner = await contractMethods.ownerOf(tokenId).call();
    assert.strictEqual(newOwner, buyer);
    let rows = { length: 0 };
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT collector.eth_addr dbOwner, wei_price FROM burn, collector
         WHERE burn.owner_id=collector.id AND nft_id=${tokenId}
         AND wei_price IS NULL`,
      );
    }
    // Put back on sale
    res = await fetch(
      `${testConfig.server}/burn/${editionId}/${newRank}/putonsale`,
      {
        method: 'put',
        headers: {
          Authorization: authHeaderBuyer,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ price: '4000000000000' }),
      },
    );
    assert.strictEqual(res.status, 200);
    const { authHeader: authHeaderAnotherBuyer } = await login(anotherBuyer);
    res = await fetch(
      `${testConfig.server}/burn/${editionId}/${newRank}/purchasetoken`,
      { headers: { Authorization: authHeaderAnotherBuyer } },
    );
    assert.strictEqual(res.status, 200);
    const [, , , , anotherCutAmount] = (await res.json()).params;
    assert.strictEqual(anotherCutAmount, '200000000000');
  }).timeout(4000);
});

describe('Purchase unrevealed burn', () => {
  it('buy a burn that has yet to be revealed', async () => {
    const [, buyer] = accounts;
    const { authHeader, id: buyerId } = await login(buyer);
    const { workId, editionId, nftIds } = await createBurnToReveal();
    const contractInfo = await contractSvc.getContractByEdition(editionId);
    const contract = await contractInfo.smartContract();
    const contractMethods = contract.methods;
    await sql.query(
      `UPDATE artwork
       SET reveal_date="2122-10-01", prereveal_wei_price=3000000000000
       WHERE id=?`,
      [workId],
    );
    let res = await fetch(
      `${testConfig.server}/burnpurchasetoken/${workId}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const { price, params, whitelisted } = await res.json();
    assert.strictEqual(params[0], nftIds[0]);
    assert.strictEqual(params[1], '3000000000000');
    assert.strictEqual(params[1], price);
    assert.ok(params[3] - Date.now() > 115000, 'Deadline in 2 mins at least');
    assert.strictEqual(params[4], '0');
    assert.strictEqual(whitelisted, false);
    const buyCall = contractMethods.buyAtPrice(...params);
    const gasEstimate = await buyCall.estimateGas({
      from: buyer,
      value: 3000000000000,
    });
    const tx = await buyCall.send({
      from: buyer,
      value: 3000000000000,
      gas: gasEstimate,
    });
    const newOwner = await contractMethods.ownerOf(nftIds[0]).call();
    assert.strictEqual(newOwner, buyer);
    let rows = { length: 0 };
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT owner_eth_addr dbOwner FROM pending_burn
         WHERE nft_id=${nftIds[0]} AND owner_eth_addr IS NOT NULL`,
      );
    }
    const dbOwner = `0x${rows[0].dbOwner.toString('hex')}`;
    assert.strictEqual(dbOwner, buyer.toLowerCase());
    rows = { length: 0 };
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT transaction_hash, seller_id, buyer_id, transaction_date,
                price, currency
         FROM burn_purchase WHERE nft_id = ${nftIds[0]}
         ORDER BY transaction_date DESC LIMIT 1`,
      );
    }
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(
      rows[0].transaction_hash.toString('hex'),
      tx.transactionHash.slice(2),
    );
    assert.strictEqual(rows[0].seller_id, null);
    assert.strictEqual(rows[0].buyer_id, buyerId);
    assert.ok(
      (rows[0].transaction_date - Date.now()) < 2000,
      'Tx registered >2s ago',
    );
    assert.strictEqual(rows[0].price, '3000000000000');
    assert.strictEqual(rows[0].currency, 'ETH');
    // Cannot buy when eveyrhitng is sold. But first, make sure it's not
    // the lock that prevents us form buying
    await sql.query(
      `UPDATE pending_burn
       SET sale_in_progress_since=NULL
       WHERE artwork_id=?`,
      [workId],
    );
    res = await fetch(
      `${testConfig.server}/burnpurchasetoken/${workId}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 409);
    res = await fetch(`${testConfig.server}/myburns`, {
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    const { works } = await res.json();
    const [purchasedBurn] = works.filter((a) => (a.id === workId));
    assert.strictEqual(purchasedBurn.editionid, undefined);
    assert.strictEqual(purchasedBurn.rank, undefined);
    // EUR price not set.
    assert.strictEqual(purchasedBurn.invoiceurl, undefined);
    assert.strictEqual(
      purchasedBurn.img,
      `https://wallburners.art/img/unrevealed/${workId}-list.webp`,
    );
  }).timeout(4000);

  it('purchase is locked for 4 minutes', async () => {
    const [, buyer] = accounts;
    const { authHeader } = await login(buyer);
    const { workId, nftIds } = await createBurnToReveal(2);
    await sql.query(
      `UPDATE artwork
       SET reveal_date="2122-10-01", prereveal_wei_price=3000000000000
       WHERE id=?`,
      [workId],
    );
    let res = await fetch(
      `${testConfig.server}/burnpurchasetoken/${workId}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    let { price, whitelisted, params } = await res.json();
    assert.strictEqual(params[0], nftIds[0]);
    assert.strictEqual(params[1], price);
    assert.strictEqual(whitelisted, false);
    res = await fetch(
      `${testConfig.server}/burnpurchasetoken/${workId}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    ({ price, whitelisted, params } = await res.json());
    assert.strictEqual(params[0], nftIds[1]);
    assert.strictEqual(params[1], price);
    assert.strictEqual(whitelisted, false);
    res = await fetch(
      `${testConfig.server}/burnpurchasetoken/${workId}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 409);
    ({ price, params } = await res.json());
    await sql.query(
      `UPDATE pending_burn
       SET sale_in_progress_since=TIMESTAMPADD(MINUTE,-5,sale_in_progress_since)
       WHERE artwork_id=? AND nft_id=${nftIds[0]}`,
      [workId],
    );
    res = await fetch(
      `${testConfig.server}/burnpurchasetoken/${workId}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    ({ price, params } = await res.json());
    assert.strictEqual(params[0], nftIds[0]);
    assert.strictEqual(params[1], price);
  });

  it('Unrevealed can be bought only between drop and reveal date', async () => {
    const [, buyer] = accounts;
    const { authHeader } = await login(buyer);
    const { workId } = await createBurnToReveal();
    await sql.query(
      `UPDATE artwork
       SET drop_date=TIMESTAMPADD(MINUTE, 1, CURRENT_TIMESTAMP()),
           reveal_date=TIMESTAMPADD(MINUTE, 2, CURRENT_TIMESTAMP()),
           prereveal_wei_price=3000000000000
       WHERE id=?`,
      [workId],
    );
    let res = await fetch(
      `${testConfig.server}/burnpurchasetoken/${workId}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 409);
    await sql.query(
      `UPDATE artwork
       SET drop_date=TIMESTAMPADD(MINUTE, -2, CURRENT_TIMESTAMP()),
           reveal_date=TIMESTAMPADD(MINUTE, -1, CURRENT_TIMESTAMP()),
           prereveal_wei_price=3000000000000
       WHERE id=?`,
      [workId],
    );
    res = await fetch(
      `${testConfig.server}/burnpurchasetoken/${workId}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 409);
    await sql.query(
      `UPDATE artwork
       SET drop_date=TIMESTAMPADD(MINUTE, -2, CURRENT_TIMESTAMP()),
           reveal_date=TIMESTAMPADD(MINUTE, 1, CURRENT_TIMESTAMP()),
           prereveal_wei_price=3000000000000
       WHERE id=?`,
      [workId],
    );
    res = await fetch(
      `${testConfig.server}/burnpurchasetoken/${workId}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
  });
});
