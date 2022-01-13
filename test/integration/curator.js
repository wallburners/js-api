import assert from 'assert';
import fetch from 'node-fetch';

import testConf from '../config.js';

describe('Curator', () => {
  it('gets info for curator 1', async () => {
    const res = await fetch(`${testConf.server}/curator/1`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.id, 1);
    assert.strictEqual(body.name, 'Pest control');
    assert.strictEqual(
      body.description,
      '<p>The only organisation allowed to cure <strong>Banksy</strong> work</p>\n',
    );
  });

  it('gets invalid curator id', async () => {
    const res = await fetch(`${testConf.server}/curator/pestme`);
    assert.strictEqual(res.status, 400);
  });

  it('gets non-existing curator', async () => {
    const res = await fetch(`${testConf.server}/curator/99999999999`);
    assert.strictEqual(res.status, 404);
  });
});
