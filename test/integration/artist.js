import assert from 'assert';
import fetch from 'node-fetch';

import testConf from '../config.js';

describe('Artist', () => {
  it('gets info for artist 1', async () => {
    const res = await fetch(`${testConf.server}/artist/1`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.id, 1);
    assert.strictEqual(body.name, 'Banksy');
    assert.match(
      body.description,
      new RegExp('<strong>Banksy</strong> is a pseudonymous England-based.*'),
    );
  });

  it('gets invalid artist id', async () => {
    const res = await fetch(`${testConf.server}/artist/banksy`);
    assert.strictEqual(res.status, 400);
  });

  it('gets non-existing artist', async () => {
    const res = await fetch(`${testConf.server}/artist/99999999999`);
    assert.strictEqual(res.status, 404);
  });
});
