import assert from 'assert';
import fetch from 'node-fetch';

import testConf from '../config.js';

import data from '../helpers/data.js';

describe('Artist', () => {
  it('gets info for artist 1', async () => {
    const res = await fetch(`${testConf.server}/artist/1`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.id, 1);
    assert.strictEqual(body.name, 'Banksy');
    assert.match(
      body.description,
      /<strong>Banksy<\/strong> is a pseudonymous England-based.*/,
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

describe('Artist search from admin', () => {
  it('search for artists at wallburners', async () => {
    const response = await fetch(
      `${testConf.server}/artists?search=bank&dns=wallburners.art`,
      { headers: { Authorization: data.adminAuth } },
    );
    assert.strictEqual(response.status, 200);
    const { moreavailable, artists } = await response.json();
    assert.strictEqual(moreavailable, false);
    assert.strictEqual(artists[0].name, 'Banksy');
  });
});
