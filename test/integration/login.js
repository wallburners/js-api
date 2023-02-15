import assert from 'assert';
import fetch from 'node-fetch';

import web3 from '../../utils/web3.js';
import sql from '../../utils/db.js';

import testConf from '../config.js';
import ensureWalletCollector from '../helpers/setupAccount.js';

describe('login and authorization headers', () => {
  it('get challenge and sign it', async () => {
    let res = await fetch(`${testConf.server}/login`);
    assert.equal(res.status, 401);
    const authenticateHdr = res.headers.get('www-authenticate');
    // Needed during dev. Not in prod.
    const acExposeHdr = res.headers.get('access-control-expose-headers');
    assert.strictEqual(acExposeHdr, 'WWW-Authenticate');
    const bearerStart = 'Bearer realm="wbr", challenge="';
    assert.ok(authenticateHdr.startsWith(bearerStart));
    const account = (await web3.eth.getAccounts())[0];
    const collectorId = await ensureWalletCollector(account);
    const challenge = authenticateHdr.slice(bearerStart.length, -1);
    const signed = await web3.eth.sign(challenge, account);
    res = await fetch(`${testConf.server}/login`, {
      headers: { Authorization: `Bearer wbr.${challenge}.${signed}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.level, 'strong');
    assert.equal(body.collectorId, collectorId);
  });

  it('login attempts with password', async () => {
    const account = (await web3.eth.getAccounts())[0];
    const collectorId = await ensureWalletCollector(account);
    const [[{ email }]] = await sql.query(
      'SELECT email FROM collector WHERE id=?',
      [collectorId],
    );
    const res = await fetch(`${testConf.server}/login`, {
      method: 'post',
      body: JSON.stringify({ email, password: 'thereisnorightpassword' }),
      headers: {
        Host: 'int.wallburners.art',
        'Content-Type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 401);
  });
});
