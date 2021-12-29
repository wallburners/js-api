import fetch from 'node-fetch';
import assert from 'assert';

import testConf from '../config.js';

describe('Artworks for collector', () => {
  it('gets works owned by collector', async () => {
    const response = await fetch(`${testConf.server}/collector/1/works`);
    assert.strictEqual(response.status, 200);
    const data = await response.json();
    assert.strictEqual(data.works.length, 2);
    if (data.works[0].id === 1) {
      assert.strictEqual(data.works[1].id, 2);
    } else {
      assert.strictEqual(data.works[1].id, 1);
      assert.strictEqual(data.works[0].id, 2);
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
    assert.strictEqual(data.works.length, 0);
  });
});

describe('Artworks for tag', () => {
  it('gets artworks with tag red', async () => {
    const response = await fetch(`${testConf.server}/tags/red/works`);
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body.works[0].name, 'Girl with Balloon');
  });

  it('gets artworks curated by unknown tag', async () => {
    const response = await fetch(`${testConf.server}/tags/nosuchtag/works`);
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body.works.length, 0);
  });
});

describe('Curator', () => {
  it('gets artworks curated by pest control', async () => {
    const response = await fetch(`${testConf.server}/curator/1/works`);
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body.works[0].name, 'Girl with Balloon');
  });

  it('gets curations for invalid id', async () => {
    const response = await fetch(`${testConf.server}/curator/abc/works`);
    assert.strictEqual(response.status, 400);
  });

  it('gets artworks curated by unknown curator', async () => {
    const response = await fetch(`${testConf.server}/curator/999999999/works`);
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body.works.length, 0);
  });
});

describe('Artist', () => {
  it('gets artworks created by Banksy', async () => {
    const response = await fetch(`${testConf.server}/artist/1/works`);
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body.works[0].name, 'Girl with Balloon');
  });

  it('gets artworks for invalid artist id', async () => {
    const response = await fetch(`${testConf.server}/artist/banksy/works`);
    assert.strictEqual(response.status, 400);
  });

  it('gets artworks created by unknown artist', async () => {
    const response = await fetch(`${testConf.server}/artist/999999999/works`);
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body.works.length, 0);
  });
});
