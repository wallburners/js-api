import assert from 'assert';

import sql from '../../utils/db.js';

import testConf from '../config.js';

describe('Collector with login/pwd (no wallet)', () => {
  const now = Date.now();
  const name = `Mr ${now}`;
  const email = `${now}@wallburners.art`;
  const password = `pwd${now}`;
  const description = 'A real-life collector, so not web3 enabled...';
  let authHeader;
  let collId;

  it('tries to login a non existing collector', async () => {
    const res = await fetch(`${testConf.server}/login`, {
      method: 'post',
      body: JSON.stringify({ email, password }),
      headers: {
        Host: 'int.wallburners.art',
        'Content-Type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 401);
  });

  it('creates collector with email/pwd and no wallet', async () => {
    const res = await fetch(`${testConf.server}/collector`, {
      method: 'post',
      body: JSON.stringify({ email, password, rawdescription: description }),
      headers: {
        Host: 'int.wallburners.art',
        'Content-Type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    const collector = await res.json();
    assert.strictEqual(collector.rawdescription, description);
    assert.strictEqual(collector.haspassword, true);
    assert.strictEqual(collector.ethAddr, undefined);
  });

  it('logs in with wrong password', async () => {
    const res = await fetch(`${testConf.server}/login`, {
      method: 'post',
      body: JSON.stringify({ email, password: 'thisisnottherightpassword' }),
      headers: {
        Host: 'int.wallburners.art',
        'Content-Type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 401);
  });

  it('logs in with password', async () => {
    const res = await fetch(`${testConf.server}/login`, {
      method: 'post',
      body: JSON.stringify({ email, password }),
      headers: {
        Host: 'int.wallburners.art',
        'Content-Type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    ({ collectorId: collId, header: authHeader } = await res.json());
    const [rows] = await sql.query(
      'SELECT * FROM collector WHERE id=?',
      [collId],
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].email, email);
    assert.strictEqual(rows[0].dns, 'wallburners.art');
  });

  it('Updates collector with header from login', async () => {
    const res = await fetch(`${testConf.server}/collector/${collId}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
      headers: {
        Authorization: authHeader,
        Host: 'int.wallburners.art',
        'Content-Type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    const collector = await res.json();
    assert.strictEqual(collector.name, name);
    assert.strictEqual(collector.haspassword, true);
    assert.strictEqual(collector.ethAddr, undefined);
    assert.strictEqual(collector.id, collId);
  });

  it('Language set automatically when logging with email/pwd', async () => {
    const [rows] = await sql.query(
      'SELECT language FROM collector WHERE id=?',
      [collId],
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].language, 'en');
    const res = await fetch(`${testConf.server}/collector/${collId}`, {
      headers: {
        Authorization: authHeader,
        'Accept-Language': 'fr-FR,fr;q=0.9',
      },
    });
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.language, 'fr');
    await sql.query(
      'UPDATE collector SET language=? WHERE id=?',
      ['en', collId],
    );
  });
});
