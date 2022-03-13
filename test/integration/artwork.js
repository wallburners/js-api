import fetch from 'node-fetch';
import assert from 'assert';

import testConf from '../config.js';

describe('Artwork', () => {
  it('gets info for Banksy artwork wihtout being logged', async () => {
    const response = await fetch(`${testConf.server}/work/1`);
    const data = await response.json();
    assert.strictEqual(response.ok, true);
    assert.strictEqual(data.name, 'Girl with Balloon');
    assert.strictEqual(data.editions[0].total, 1);
    assert.strictEqual(data.editions[0].rarenesscode, 'unique');
    assert.match(data.description, /<strong>Banksy<\/strong>/);
  });

  it('gets info for artwork without burns', async () => {
    const response = await fetch(`${testConf.server}/work/3`);
    const artwork = await response.json();
    assert.strictEqual(response.ok, true);
    const edition = artwork.editions.at(-1);
    assert.strictEqual(edition.id, '5');
    assert.strictEqual(edition.total, 0);
  });

  it('gets info for sold out artwork', async () => {
    const response = await fetch(`${testConf.server}/work/2`);
    const artwork = await response.json();
    assert.strictEqual(response.ok, true);
    //  Always last because we keep adding burns to edition 2.
    const edition = artwork.editions.at(-1);
    assert.strictEqual(edition.id, '3');
    assert.strictEqual(edition.left, 0);
  });
});
