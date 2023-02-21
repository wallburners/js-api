import assert from 'assert';
import fetch from 'node-fetch';

import sql from '../../utils/db.js';

import testConf from '../config.js';

import data from '../helpers/data.js';

describe('Read tags', () => {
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
    const res = await fetch(
      `${testConf.server}/tags?search=n&dns=wallburners.art`,
    );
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
    let res = await fetch(
      `${testConf.server}/tags?search=n&limit=2&dns=wallburners.art`,
    );
    assert.strictEqual(res.status, 200);
    let body = await res.json();
    assert.strictEqual(body.moreavailable, true);
    assert.strictEqual(body.tags.length, 2);
    assert.strictEqual(body.tags[0], 'balloon');
    assert.strictEqual(body.tags[1], 'anonymous');
    res = await fetch(
      `${testConf.server}/tags?search=n&offset=2&limit=2&dns=wallburners.art`,
    );
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.moreavailable, true);
    assert.strictEqual(body.tags.length, 2);
    assert.strictEqual(body.tags[0], 'england');
    assert.strictEqual(body.tags[1], 'founder');
    res = await fetch(
      `${testConf.server}/tags?search=n&offset=4&limit=2&dns=wallburners.art`,
    );
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.moreavailable, false);
    assert.strictEqual(body.tags.length, 0);
  });

  it('SQL injection', async () => {
    const res = await fetch(
      `${testConf.server}/tags?search=%27;SELECT * FROMartwork&dns=wallburners.art`,
    );
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.moreavailable, false);
    assert.strictEqual(body.tags.length, 0);
  });
});

describe('Update work tags', () => {
  it('sets tag for artwork 1', async () => {
    let res = await fetch(`${testConf.server}/work/admin/1/tags/testtag`, {
      method: 'put',
      headers: { Authorization: data.adminAuth },
    });
    assert.strictEqual(res.status, 200);
    let [rows] = await sql.query(
      'SELECT tag FROM artwork_tag WHERE artwork_id=1',
    );
    const tagCount = rows.length;
    assert.ok(rows.map((r) => r.tag).includes('testtag'));
    res = await fetch(`${testConf.server}/work/admin/1/tags/testtag`, {
      method: 'delete',
      headers: { Authorization: data.adminAuth },
    });
    assert.strictEqual(res.status, 200);
    [rows] = await sql.query('SELECT tag FROM artwork_tag WHERE artwork_id=1');
    assert.strictEqual(rows.length, tagCount - 1);
    assert.ok(!rows.map((r) => r.tag).includes('testtag'));
  });

  it('spaces are trimmed from tags', async () => {
    let [rows] = await sql.query(
      'SELECT tag FROM artwork_tag WHERE artwork_id=1',
    );
    const tagCount = rows.length;
    let res = await fetch(`${testConf.server}/work/admin/1/tags/%20testtag%20`, {
      method: 'put',
      headers: { Authorization: data.adminAuth },
    });
    assert.strictEqual(res.status, 200);
    [rows] = await sql.query('SELECT tag FROM artwork_tag WHERE artwork_id=1');
    assert.strictEqual(rows.length, tagCount + 1);
    assert.ok(rows.map((r) => r.tag).includes('testtag'));
    res = await fetch(`${testConf.server}/work/admin/1/tags/testtag`, {
      method: 'delete',
      headers: { Authorization: data.adminAuth },
    });
    assert.strictEqual(res.status, 200);
  });

  it('double set/unset', async () => {
    let [rows] = await sql.query(
      'SELECT tag FROM artwork_tag WHERE artwork_id=1',
    );
    const tagCount = rows.length;
    let res = await fetch(`${testConf.server}/work/admin/1/tags/testtag`, {
      method: 'put',
      headers: { Authorization: data.adminAuth },
    });
    assert.strictEqual(res.status, 200);
    [rows] = await sql.query('SELECT tag FROM artwork_tag WHERE artwork_id=1');
    assert.strictEqual(rows.length, tagCount + 1);
    assert.ok(rows.map((r) => r.tag).includes('testtag'));
    res = await fetch(`${testConf.server}/work/admin/1/tags/testtag`, {
      method: 'put',
      headers: { Authorization: data.adminAuth },
    });
    assert.strictEqual(res.status, 200);
    [rows] = await sql.query('SELECT tag FROM artwork_tag WHERE artwork_id=1');
    assert.strictEqual(rows.length, tagCount + 1);
    assert.ok(rows.map((r) => r.tag).includes('testtag'));
    res = await fetch(`${testConf.server}/work/admin/1/tags/testtag`, {
      method: 'delete',
      headers: { Authorization: data.adminAuth },
    });
    assert.strictEqual(res.status, 200);
    [rows] = await sql.query('SELECT tag FROM artwork_tag WHERE artwork_id=1');
    assert.strictEqual(rows.length, tagCount);
    assert.ok(!rows.map((r) => r.tag).includes('testtag'));
    res = await fetch(`${testConf.server}/work/admin/1/tags/testtag`, {
      method: 'delete',
      headers: { Authorization: data.adminAuth },
    });
    assert.strictEqual(res.status, 200);
    [rows] = await sql.query('SELECT tag FROM artwork_tag WHERE artwork_id=1');
    assert.strictEqual(rows.length, tagCount);
  });

  it('public cannot update tags', async () => {
    let res = await fetch(`${testConf.server}/work/admin/1/tags/testtag`, {
      method: 'put',
    });
    assert.strictEqual(res.status, 403);
    res = await fetch(`${testConf.server}/work/admin/1/tags/testtag`, {
      method: 'delete',
    });
    assert.strictEqual(res.status, 403);
  });

  it('can only create tags on existing artworks', async () => {
    const res = await fetch(
      `${testConf.server}/work/admin/404404/tags/testtag`,
      { method: 'put', headers: { Authorization: data.adminAuth } },
    );
    assert.strictEqual(res.status, 404);
  });

  after(async () => {
    await sql.query('DELETE FROM artwork_tag WHERE tag=?', ['testtag']);
  });
});
