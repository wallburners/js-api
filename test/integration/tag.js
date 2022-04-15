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

  it('lists tags with n', async () => {
    const res = await fetch(`${testConf.server}/tags?search=n`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.moreavailable, false);
    assert.strictEqual(body.tags.length, 4);
    // artist
    assert.ok(body.tags.includes('england'));
    assert.ok(body.tags.includes('anonymous'));
    // artwork
    assert.ok(body.tags.includes('balloon'));
    // collector
    assert.ok(body.tags.includes('founder'));
  });

  it('tags pagination', async () => {
    let res = await fetch(`${testConf.server}/tags?search=n&limit=2`);
    assert.strictEqual(res.status, 200);
    let body = await res.json();
    assert.strictEqual(body.moreavailable, true);
    assert.strictEqual(body.tags.length, 2);
    assert.strictEqual(body.tags[0], 'balloon');
    assert.strictEqual(body.tags[1], 'anonymous');
    res = await fetch(`${testConf.server}/tags?search=n&offset=2&limit=2`);
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.moreavailable, true);
    assert.strictEqual(body.tags.length, 2);
    assert.strictEqual(body.tags[0], 'england');
    assert.strictEqual(body.tags[1], 'founder');
    res = await fetch(`${testConf.server}/tags?search=n&offset=4&limit=2`);
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.moreavailable, false);
    assert.strictEqual(body.tags.length, 0);
  });

  it('SQL injection', async () => {
    const res = await fetch(
      `${testConf.server}/tags?search=%27;SELECT * FROMartwork`,
    );
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.moreavailable, false);
    assert.strictEqual(body.tags.length, 0);
  });
});
