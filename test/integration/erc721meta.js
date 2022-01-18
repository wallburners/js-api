import assert from 'assert';
import fetch from 'node-fetch';

import testConf from '../config.js';

describe('ERC721Meta', () => {
  it('gets info for Banksy burn', async () => {
    const response = await fetch(
      `${testConf.server}/erc721meta/4294967297`,
    );
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body.name, 'Girl with Balloon by Banksy - 1/1');
    assert.match(body.description, /<strong>Banksy<\/strong>/);
    assert.match(body.external_url, /http.*burn\/0x00*100000001/);
    assert.match(body.image, /http.*edition\/1.jpg$/);
  });
});
