import assert from 'assert';
import fetch from 'node-fetch';

import testConf from '../config.js';

describe('Curator', () => {
  it('gets artworks curated by pest control', async () => {
    const response = await fetch(`${testConf.server}/curator/1/works`);
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body[0].name, 'Girl with Balloon');
  });

  it('gets curations for invalid id', async () => {
    const response = await fetch(`${testConf.server}/curator/abc/works`);
    assert.strictEqual(response.status, 400);
  });

  it('gets artworks curated by unknown curator', async () => {
    const response = await fetch(`${testConf.server}/curator/999999999/works`);
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body.length, 0);
  });
});
