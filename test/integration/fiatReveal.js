import assert from 'assert';
import fetch from 'node-fetch';
import { spawnSync } from 'child_process';

import sql from '../../utils/db.js';

import createBurnToReveal from '../helpers/createBurnToReveal.js';
import { newLoggedInPwdAccount } from '../helpers/login.js';

import testConfig from '../config.js';

const { id, authHeader } = await newLoggedInPwdAccount();

describe('Purchase unrevealed burn in fiat then release', () => {
  it('create unrevealed burn and buy it in fiat', async () => {
    const { workId, editionId } = await createBurnToReveal(
      1,
      { prerevealprice: '10000000000000000' },
    );
    let res = await fetch(
      `${testConfig.server}/purchase/square/unrevealed/token/${workId}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const {
      eurocentprice,
      pricetag,
      pricetageuro,
      whitelisted,
      purchasetoken,
    } = await res.json();
    assert.match(pricetag, /^0\.01 ETH$/);
    assert.match(pricetageuro, /^[0-9]{1,2}(\.[0-9]{1,2}|) €$/);
    assert.strictEqual(whitelisted, false);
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
    spawnSync('node', ['scripts/reveal.js', workId], { stdio: 'inherit' });
    const [[{ owner_id: ownerId, nft_id: nftId }]] = await sql.query(
      `SELECT owner_id, nft_id FROM burn, edition
       WHERE artwork_id=? AND edition_id=edition.id AND rank=1`,
      [workId],
    );
    assert.strictEqual(ownerId, id);
    assert.strictEqual(nftId, null);
    const [[row]] = await sql.query(
      `SELECT * FROM burn_purchase
       WHERE edition_id=? AND rank=1`,
      [editionId],
    );
    assert.strictEqual(row.nft_id, null);
    assert.strictEqual(row.seller_id, null);
    assert.strictEqual(row.eur_cent_price, eurocentprice);
    assert.strictEqual(row.price, eurocentprice.toString());
    assert.strictEqual(row.currency, 'EUR');
    assert.strictEqual(row.currency_multiplier, 2);
    assert.strictEqual(row.contract_id, null);
    assert.strictEqual(row.payment_scope, 'square');
    assert.strictEqual(row.buyer_id, ownerId);
  }).timeout(4000);
});
