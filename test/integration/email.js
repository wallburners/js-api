import assert from 'assert';
import fetch from 'node-fetch';

import sql from '../../utils/db.js';

import data from '../helpers/data.js';

import testConf from '../config.js';

async function clean() {
  await sql.query(
    'DELETE FROM prospect WHERE artwork_id = ?',
    [data.banksyWork],
  );
  await sql.query('DELETE FROM prospect WHERE tag = ?', ['collection']);
}

describe('Register email for artwork', () => {
  before(clean);

  it('Old URL is dead', async () => {
    const email = 'antoine@wallburners.art';
    const res = await fetch(
      `${testConf.server}/work/1/email`,
      {
        method: 'put',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(email),
      },
    );
    assert.strictEqual(res.status, 404);
  });

  it('Add email to Banksy burn', async () => {
    const email = 'antoine@wallburners.art';
    const res = await fetch(
      `${testConf.server}/email`,
      {
        method: 'put',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, workid: data.banksyWork }),
      },
    );
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body, email);
    const [rows] = await sql.query(
      'SELECT created FROM prospect WHERE artwork_id=? AND email=?',
      [data.banksyWork, email],
    );
    assert.strictEqual(rows.length, 1);
    const createdts = rows[0].created.getTime();
    const nowts = (new Date()).getTime();
    assert.ok(createdts < nowts);
    assert.ok(nowts - createdts < 2000);
  });

  it('Double register is fine', async () => {
    const email = 'antoine@wallburners.art';
    let res = await fetch(`${testConf.server}/email`, {
      method: 'put',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, workid: data.banksyWork }),
    });
    assert.strictEqual(res.status, 200);
    let body = await res.json();
    assert.strictEqual(body, email);
    res = await fetch(`${testConf.server}/email`, {
      method: 'put',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, workid: data.banksyWork }),
    });
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body, email);
  });

  it('Register non-existing work', async () => {
    const email = 'antoine@wallburners.art';
    const res = await fetch(
      `${testConf.server}/email`,
      {
        method: 'put',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, workid: 999999999 }),
      },
    );
    assert.strictEqual(res.status, 404);
  });

  it('Register collection', async () => {
    const email = 'antoine@wallburners.art';
    const tag = 'collection';
    const res = await fetch(
      `${testConf.server}/email`,
      {
        method: 'put',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, tag }),
      },
    );
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body, email);
    const [rows] = await sql.query(
      `SELECT created FROM prospect
       WHERE tag=? AND email=? AND dns='wallburners.art'`,
      [tag, email],
    );
    assert.strictEqual(rows.length, 1);
    const createdts = rows[0].created.getTime();
    const nowts = (new Date()).getTime();
    assert.ok(createdts < nowts);
    assert.ok(nowts - createdts < 1000);
  });

  it('Register non-existing collection', async () => {
    const email = 'antoine@wallburners.art';
    const res = await fetch(
      `${testConf.server}/email`,
      {
        method: 'put',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, tag: 'lacollectionquinexisterajamais' }),
      },
    );
    assert.strictEqual(res.status, 404);
  });

  after(clean);
});
