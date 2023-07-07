import assert from 'assert';
import fetch from 'node-fetch';

import sql from '../../utils/db.js';

import burnSvc from '../../services/BurnService.js';
import editionSvc from '../../services/EditionService.js';

import createBurn from '../helpers/createBurn.js';
import createBurnToReveal from '../helpers/createBurnToReveal.js';
import { newLoggedInPwdAccount } from '../helpers/login.js';

import testConfig from '../config.js';

const { authHeader } = await newLoggedInPwdAccount();

describe('Limits per account', () => {
  it('free mint of regular burns', async () => {
    const { workId, editionId: ed1 } = await createBurn(2);
    const ed2 = await editionSvc.createEdition({
      artworkId: workId,
      description: { en: 'English edition' },
    });
    await burnSvc.createBurn(ed2);
    await burnSvc.createBurn(ed2);

    await sql.query(
      `UPDATE burn, edition SET wei_price=0 WHERE edition.artwork_id=?
       AND burn.edition_id=edition.id`,
      [workId],
    );
    // Only one mint on first edition
    await sql.query(
      'UPDATE edition SET max_mint_per_account=1 WHERE id=?',
      [ed1],
    );
    // Two mints max on work
    await sql.query(
      'UPDATE artwork SET max_mint_per_account=2 WHERE id=?',
      [workId],
    );
    let res = await fetch(
      `${testConfig.server}/purchase/square/token/${ed1}/1`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    let { purchasetoken } = await res.json();
    res = await fetch(`${testConfig.server}/purchase/square/payment`, {
      method: 'POST',
      body: JSON.stringify({
        eurocentprice: 0,
        purchasetoken,
      }),
      headers: {
        Authorization: authHeader,
        'Content-type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    res = await fetch(
      `${testConfig.server}/purchase/square/token/${ed1}/2`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 409);
    let [{ message: msg, max, maxtype }] = await res.json();
    assert.match(msg, /No more than 1 .*edition/);
    assert.strictEqual(max, 1);
    assert.strictEqual(maxtype, 'edition');

    res = await fetch(
      `${testConfig.server}/purchase/square/token/${ed2}/1`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    ({ purchasetoken } = await res.json());
    res = await fetch(`${testConfig.server}/purchase/square/payment`, {
      method: 'POST',
      body: JSON.stringify({
        eurocentprice: 0,
        purchasetoken,
      }),
      headers: {
        Authorization: authHeader,
        'Content-type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    res = await fetch(
      `${testConfig.server}/purchase/square/token/${ed2}/2`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 409);
    ([{ message: msg, max, maxtype }] = await res.json());
    assert.match(msg, /No more than 2 .*work/);
    assert.strictEqual(max, 2);
    assert.strictEqual(maxtype, 'work');
  });

  it('free mint of unrevealed burns', async () => {
    const { workId } = await createBurnToReveal(2);

    await sql.query(
      `UPDATE artwork SET prereveal_wei_price=0, max_mint_per_account=1
       WHERE id=?`,
      [workId],
    );
    let res = await fetch(
      `${testConfig.server}/purchase/square/unrevealed/token/${workId}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const { purchasetoken } = await res.json();
    res = await fetch(`${testConfig.server}/purchase/square/payment`, {
      method: 'POST',
      body: JSON.stringify({
        eurocentprice: 0,
        purchasetoken,
      }),
      headers: {
        Authorization: authHeader,
        'Content-type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    res = await fetch(
      `${testConfig.server}/purchase/square/unrevealed/token/${workId}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 409);
    const [{ message: msg, max, maxtype }] = await res.json();
    assert.match(msg, /No more than 1 .*work/);
    assert.strictEqual(max, 1);
    assert.strictEqual(maxtype, 'work');
  });
});
