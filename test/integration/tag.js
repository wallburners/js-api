import assert from 'assert';
import fetch from 'node-fetch';

import testConf from '../config.js';

describe('Tag', () => {
  it('gets info for tag collection', async () => {
    const res = await fetch(`${testConf.server}/tags/collection`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.tag, 'collection');
    assert.strictEqual(body.name, 'La collection');
    assert.strictEqual(
      body.description.trim(),
      '<p>The queen&#39;s collection</p>',
    );
  });

  it('gets non-existing tag', async () => {
    const res = await fetch(`${testConf.server}/tags/this-atg-does-not-exist`);
    assert.strictEqual(res.status, 404);
  });
});
