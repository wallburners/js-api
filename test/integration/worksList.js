import fetch from 'node-fetch';
import assert from 'assert';

import testConf from '../config.js';

describe('Artworks for collector', () => {
  it('gets works owned by collector', async () => {
    const response = await fetch(`${testConf.server}/collector/1/works`);
    assert.strictEqual(response.status, 200);
    const data = await response.json();
    assert.strictEqual(data.length, 2);
    if (data[0].id === 1) {
      assert.strictEqual(data[1].id, 2);
    } else {
      assert.strictEqual(data[1].id, 1);
      assert.strictEqual(data[0].id, 2);
    }
  });

  it('Invalid collectorId', async () => {
    const response = await fetch(`${testConf.server}/collector/gerard/works`);
    assert.strictEqual(response.status, 400);
  });

  it('Collector ID does not exist', async () => {
    const response = await fetch(`${testConf.server}/collector/99999999/works`);
    assert.strictEqual(response.status, 200);
    const data = await response.json();
    assert.strictEqual(data.length, 0);
  });
});
