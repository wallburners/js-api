import fetch from 'node-fetch';
import assert from 'assert';

import testConf from '../config.js';

import sql from '../../utils/db.js';

import data from '../helpers/data.js';

describe('Artwork', () => {
  it('gets info for Banksy artwork wihtout being logged', async () => {
    const response = await fetch(`${testConf.server}/work/1`);
    assert.strictEqual(response.ok, true);
    const work = await response.json();
    assert.strictEqual(work.name, 'Girl with Balloon');
    assert.strictEqual(work.editions[0].total, 1);
    assert.strictEqual(work.editions[0].rarenesscode, 'unique');
    assert.match(work.description, /<strong>Banksy<\/strong>/);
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

describe('Artwork admin', () => {
  it('gets admin work version', async () => {
    const [[row]] = await sql.query('SELECT * FROM contract WHERE id=1');
    const response = await fetch(`${testConf.server}/work/admin/1`, {
      headers: { Authorization: data.adminAuth },
    });
    assert.strictEqual(response.status, 200);
    const work = await response.json();
    assert.match(work.rawdescription.fr, /^L'original.*\*\*Banksy/);
    assert.match(work.rawdescription.en, /^The original.*\*\*Banksy/);
    assert.strictEqual(work.editions, undefined);
    assert.match(work.contractaddr, /^0x[A-Fa-f0-9]{40}$/);
    assert.strictEqual(
      work.contractaddr,
      `0x${row.contract_addr.toString('hex')}`,
    );
  });

  it('Admin view of work not available to public', async () => {
    const response = await fetch(`${testConf.server}/work/admin/1`);
    assert.strictEqual(response.status, 403);
  });

  it('Not found', async () => {
    const response = await fetch(`${testConf.server}/work/admin/404404`, {
      headers: { Authorization: data.adminAuth },
    });
    assert.strictEqual(response.status, 404);
  });
});
