import assert from 'assert';
import fetch from 'node-fetch';
import fs from 'fs';
import path from 'path';

import sql from '../../utils/db.js';

import burnSvc from '../../services/BurnService.js';

import createBurn from '../helpers/createBurn.js';
import createBurnToReveal from '../helpers/createBurnToReveal.js';
import { newLoggedInPwdAccount } from '../helpers/login.js';

import config from '../../config.js';

import testConfig from '../config.js';

const { id, authHeader } = await newLoggedInPwdAccount();

describe('Purchase burns in fiat', () => {
  it('create burn and buy it in fiat', async () => {
    const { editionId, ranks: [rank] } = await createBurn();
    // .01 ETH
    await burnSvc.onSale(editionId, 1, '10000000000000000', null);
    let res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const {
      locationid,
      applicationid,
      eurocentprice,
      pricetag,
      pricetageuro,
      whitelisted,
      purchasetoken,
    } = await res.json();
    assert.strictEqual(locationid, config.payment.square.locationId);
    assert.strictEqual(applicationid, config.payment.square.applicationId);
    assert.strictEqual(whitelisted, false);
    //  ETH between 400 and 8000 €.
    assert.ok(eurocentprice > 400);
    assert.ok(eurocentprice < 8000);
    assert.ok(purchasetoken.length > 40);
    assert.match(pricetag, /^0\.01 ETH$/);
    assert.match(pricetageuro, /^[0-9]{1,2}\.[0-9]{1,2} €$/);
    res = await fetch(`${testConfig.server}/purchase/square/payment`, {
      method: 'POST',
      body: JSON.stringify({
        eurocentprice,
        sourceid: 'cnon:card-nonce-ok',
        purchasetoken,
      }),
      headers: {
        Authorization: authHeader,
        'Content-type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    const [[{ owner_id: ownerId, nft_id: nftId }]] = await sql.query(
      'SELECT owner_id, nft_id FROM burn WHERE edition_id=? AND rank=?',
      [editionId, rank],
    );
    assert.strictEqual(ownerId, id);
    assert.strictEqual(nftId, null);
    const [[{
      eur_cent_price: dbEuroCentPrice,
      invoice_id: invoiceId,
    }]] = await sql.query(
      `SELECT eur_cent_price, invoice_id
       FROM burn_purchase WHERE edition_id=? AND rank=?`,
      [editionId, rank],
    );
    assert.strictEqual(dbEuroCentPrice, eurocentprice);
    const invoice = path.join(
      config.asset.folder,
      'invoices',
      `${invoiceId.toString().padStart(7, '0')}.pdf`,
    );
    const stats = fs.statSync(invoice);
    assert.ok(Math.round(stats.size / 1024) > 30, 'Invoice file is too small');
    assert.strictEqual(nftId, null);
  }).timeout(4000);

  it('problem with payment', async () => {
    const { editionId, ranks: [rank] } = await createBurn();
    // .01 ETH
    await burnSvc.onSale(editionId, 1, '10000000000000000', null);
    let res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const { eurocentprice, purchasetoken } = await res.json();
    res = await fetch(`${testConfig.server}/purchase/square/payment`, {
      method: 'POST',
      body: JSON.stringify({
        eurocentprice,
        sourceid: 'cnon:card-nonce-declined',
        purchasetoken,
      }),
      headers: {
        Authorization: authHeader,
        'Content-type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 400);
    const body = await res.text();
    assert.match(body, /GENERIC_DECLINE/);
  }).timeout(4000);

  it('create unrevealed burn and buy it in fiat', async () => {
    const { workId } = await createBurnToReveal(
      1,
      { prerevealprice: '10000000000000000' },
    );
    let res = await fetch(
      `${testConfig.server}/purchase/square/unrevealed/token/${workId}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const {
      locationid,
      applicationid,
      eurocentprice,
      pricetag,
      pricetageuro,
      whitelisted,
      purchasetoken,
    } = await res.json();
    assert.strictEqual(locationid, config.payment.square.locationId);
    assert.strictEqual(applicationid, config.payment.square.applicationId);
    assert.strictEqual(whitelisted, false);
    assert.match(pricetag, /^0\.01 ETH$/);
    assert.match(pricetageuro, /^[0-9]{1,2}\.[0-9]{1,2} €$/);
    //  ETH between 400 and 8000 €.
    assert.ok(eurocentprice > 400);
    assert.ok(eurocentprice < 8000);
    assert.ok(purchasetoken.length > 40);
    res = await fetch(`${testConfig.server}/purchase/square/payment`, {
      method: 'POST',
      body: JSON.stringify({
        eurocentprice,
        sourceid: 'cnon:card-nonce-ok',
        purchasetoken,
      }),
      headers: {
        Authorization: authHeader,
        'Content-type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    const [[{ owner_id: ownerId, owner_eth_addr: ethAddr }]] = await sql.query(
      `SELECT owner_id, owner_eth_addr FROM pending_burn
       WHERE artwork_id=? AND artwork_rank=1`,
      [workId],
    );
    assert.strictEqual(ownerId, id);
    assert.strictEqual(ethAddr, null);
  });

  it('buy a burn not on sale', async () => {
    const { editionId, ranks: [rank] } = await createBurn();
    const res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 409);
  });

  it('buy a non-existing burn', async () => {
    const res = await fetch(
      `${testConfig.server}/purchase/square/token/2/404404`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 404);
    const body = await res.json();
    assert.strictEqual(body[0].message, 'No burn for 2/404404');
  });

  it('Buy, resell fails', async () => {
    const { editionId, ranks: [rank] } = await createBurn();
    // .01 ETH
    await burnSvc.onSale(editionId, rank, '10000000000000000', null);
    let res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const {
      eurocentprice,
      purchasetoken,
    } = await res.json();
    res = await fetch(`${testConfig.server}/purchase/square/payment`, {
      method: 'POST',
      body: JSON.stringify({
        eurocentprice,
        sourceid: 'cnon:card-nonce-ok',
        purchasetoken,
      }),
      headers: {
        Authorization: authHeader,
        'Content-type': 'application/json',
      },
    });
    const url = `${testConfig.server}/burn/${editionId}/${rank}/putonsale`;
    res = await fetch(url, {
      method: 'put',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ price: '1000000000000000' }),
    });
    assert.strictEqual(res.status, 409);
    const [{ message }] = await res.json();
    assert.match(message, /not minted/);
  }).timeout(4000);

  it('can give a burn in fiat (sell at 0)', async () => {
    const { editionId, ranks: [rank] } = await createBurn();
    // .01 ETH
    await burnSvc.onSale(editionId, 1, '0', null);
    let res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const {
      locationid,
      applicationid,
      eurocentprice,
      pricetag,
      pricetageuro,
      purchasetoken,
    } = await res.json();
    assert.strictEqual(locationid, config.payment.square.locationId);
    assert.strictEqual(applicationid, config.payment.square.applicationId);
    assert.strictEqual(eurocentprice, 0);
    assert.ok(purchasetoken.length > 40);
    assert.strictEqual(pricetag, '0 ETH');
    assert.strictEqual(pricetageuro, '0 €');
    res = await fetch(`${testConfig.server}/purchase/square/payment`, {
      method: 'POST',
      body: JSON.stringify({
        eurocentprice,
        purchasetoken,
      }),
      headers: {
        Authorization: authHeader,
        'Content-type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    const [[{ owner_id: ownerId, nft_id: nftId }]] = await sql.query(
      'SELECT owner_id, nft_id FROM burn WHERE edition_id=? AND rank=?',
      [editionId, rank],
    );
    assert.strictEqual(ownerId, id);
    assert.strictEqual(nftId, null);
    // Do not record a purchase when it's given away.
    const [rows] = await sql.query(
      `SELECT eur_cent_price, invoice_id
       FROM burn_purchase WHERE edition_id=? AND rank=?`,
      [editionId, rank],
    );
    assert.strictEqual(rows.length, 0);
  }).timeout(4000);
});
