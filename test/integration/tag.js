import assert from 'assert';
import fetch from 'node-fetch';

import testConf from '../config.js';

describe('Tag', () => {
  it('gets artworks with tag red', async () => {
    const response = await fetch(`${testConf.server}/tags/red/works`);
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body[0].name, 'Girl with Balloon');
  });

  it('gets artworks curated by unknown tag', async () => {
    const response = await fetch(`${testConf.server}/tags/nosuchtag/works`);
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body.length, 0);
  });
});
