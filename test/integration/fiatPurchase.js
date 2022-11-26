import assert from 'assert';
import fetch from 'node-fetch';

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
      purchasetoken,
    } = await res.json();
    assert.strictEqual(locationid, config.payment.square.locationId);
    assert.strictEqual(applicationid, config.payment.square.applicationId);
    //  ETH between 400 and 8000 €.
    assert.ok(eurocentprice > 400);
    assert.ok(eurocentprice < 8000);
    assert.ok(purchasetoken.length > 40);
    assert.match(pricetag, /^0\.01 ETH.*€$/);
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
      purchasetoken,
    } = await res.json();
    assert.strictEqual(locationid, config.payment.square.locationId);
    assert.strictEqual(applicationid, config.payment.square.applicationId);
    assert.match(pricetag, /^0\.01 ETH.*€$/);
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

  it('Buy, resell, new buyer', async () => {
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
    const {
      id: buyer2Id,
      authHeader: buyer2Hdr,
    } = await newLoggedInPwdAccount();
    // .001 ETH
    await burnSvc.onSale(editionId, rank, '1000000000000000', id);
    res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: buyer2Hdr } },
    );
    assert.strictEqual(res.status, 200);
    const {
      eurocentprice: eurocentprice2,
      purchasetoken: purchasetoken2,
    } = await res.json();
    res = await fetch(`${testConfig.server}/purchase/square/payment`, {
      method: 'POST',
      body: JSON.stringify({
        eurocentprice: eurocentprice2,
        sourceid: 'cnon:card-nonce-ok',
        purchasetoken: purchasetoken2,
      }),
      headers: {
        Authorization: buyer2Hdr,
        'Content-type': 'application/json',
      },
    });
    const [[{ owner_id: ownerId, nft_id: nftId }]] = await sql.query(
      'SELECT owner_id, nft_id FROM burn WHERE edition_id=? AND rank=?',
      [editionId, rank],
    );
    assert.strictEqual(ownerId, buyer2Id);
    assert.strictEqual(nftId, null);
  }).timeout(6000);
});
