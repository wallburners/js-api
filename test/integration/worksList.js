import fetch from 'node-fetch';
import assert from 'assert';

import testConf from '../config.js';

import data from '../helpers/data.js';

describe('Artworks for collector', () => {
  it('gets works owned by collector', async () => {
    const response = await fetch(`${testConf.server}/collector/1/works`);
    assert.strictEqual(response.status, 200);
    const result = await response.json();
    assert.strictEqual(result.works.length, 2);
    if (result.works[0].id === 1) {
      assert.strictEqual(result.works[1].id, 2);
    } else {
      assert.strictEqual(result.works[1].id, 1);
      assert.strictEqual(result.works[0].id, 2);
    }
  });

  it('Invalid collectorId', async () => {
    const response = await fetch(`${testConf.server}/collector/gerard/works`);
    assert.strictEqual(response.status, 400);
  });

  it('Collector ID does not exist', async () => {
    const response = await fetch(`${testConf.server}/collector/99999999/works`);
    assert.strictEqual(response.status, 200);
    const result = await response.json();
    assert.strictEqual(result.works.length, 0);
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

describe('List works as admin', () => {
  it('public cannot list works', async () => {
    const response = await fetch(`${testConf.server}/works?search=a`);
    assert.strictEqual(response.status, 403);
  });

  it('gets girl with balloon', async () => {
    const response = await fetch(`${testConf.server}/works?search=with`, {
      headers: { Authorization: data.adminAuth },
    });
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body.moreavailable, false);
    assert.strictEqual(body.works.length, 1);
    assert.strictEqual(body.works[0].name, 'Girl with Balloon');
  });

  it('gets many works', async () => {
    const response = await fetch(`${testConf.server}/works?search=a`, {
      headers: { Authorization: data.adminAuth },
    });
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.ok(body.works.length > 2, '3 works like %a% in test dataset');
    // Do not find artworks for which you are not authorized
    assert.strictEqual(
      body.works.filter((w) => w.name === 'Rabbit with flower').length,
      0,
    );
  });
});
