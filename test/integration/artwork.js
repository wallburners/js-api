import path from 'path';
import fs from 'fs';
import fetch from 'node-fetch';
import assert from 'assert';

import testConf from '../config.js';

import config from '../../config.js';

import sql from '../../utils/db.js';

import data from '../helpers/data.js';
import hashfile from '../helpers/hashfile.js';
import createBurnToReveal from '../helpers/createBurnToReveal.js';

import tagSvc from '../../services/TagService.js';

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

  it('gets info from editionId', async () => {
    const response = await fetch(`${testConf.server}/workbyedition/3`);
    assert.strictEqual(response.ok, true);
    const work = await response.json();
    assert.strictEqual(work.editions.length, 2);
    assert.strictEqual(work.editions[0].id, '2');
    assert.strictEqual(work.editions[0].exclusivepreviews.length, 2);
    assert.strictEqual(work.editions[1].id, '3');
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

  it('Update max mint per account', async () => {
    let response = await fetch(`${testConf.server}/work/admin/1`, {
      headers: { Authorization: data.adminAuth },
    });
    assert.strictEqual(response.status, 200);
    await response.json();
    response = await fetch(`${testConf.server}/work/admin/1`, {
      method: 'put',
      body: JSON.stringify({ maxmintperaccount: 2 }),
      headers: {
        Authorization: data.adminAuth,
        'Content-Type': 'application/json',
      },
    });
    let [[row]] = await sql.query('SELECT * FROM artwork WHERE id=1');
    assert.strictEqual(row.max_mint_per_account, 2);
    response = await fetch(`${testConf.server}/work/admin/1`, {
      method: 'put',
      body: JSON.stringify({ maxmintperaccount: 0 }),
      headers: {
        Authorization: data.adminAuth,
        'Content-Type': 'application/json',
      },
    });
    [[row]] = await sql.query('SELECT * FROM artwork WHERE id=1');
    assert.strictEqual(row.max_mint_per_account, 0);
  });
});

const { buffer } = await fs.promises.readFile(path.join(
  config.asset.folder,
  'private',
  '1',
  'balloon.jpg',
));

describe('Artwork setting images', () => {
  it('Upload list image', async () => {
    const response = await fetch(`${testConf.server}/work/admin/1/img/list`, {
      method: 'put',
      headers: { Authorization: data.adminAuth },
      body: buffer,
    });
    assert.strictEqual(response.status, 200);
    const { url } = await response.json();
    assert.match(url, /^http.*\/img\/artwork\/1-list.webp/);
    const file = path.join(config.asset.folder, 'img/artwork/1-list.webp');
    const hash = await hashfile(file);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      hash,
      '371a3e13b767ae83816085ba7bdb31c36e681e1907cab85380c5b96b13dd80dc',
    );
  });

  it('Upload banner image', async () => {
    const response = await fetch(`${testConf.server}/work/admin/1/img/banner`, {
      method: 'put',
      headers: { Authorization: data.adminAuth },
      body: buffer,
    });
    assert.strictEqual(response.status, 200);
    const { url } = await response.json();
    assert.match(url, /^http.*\/img\/artwork\/1.webp/);
    const file = path.join(config.asset.folder, 'img/artwork/1.webp');
    const hash = await hashfile(file);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      hash,
      'f27ef152f17057bbe91493df48c1cf4e009a0f5a6772ede8ef636bac6cbfb0e8',
    );
  });

  it('Not found', async () => {
    const resp = await fetch(`${testConf.server}/work/admin/404404/img/list`, {
      method: 'put',
      headers: { Authorization: data.adminAuth },
      body: buffer,
    });
    assert.strictEqual(resp.status, 404);
  });

  it('Not authorized', async () => {
    const response = await fetch(`${testConf.server}/work/admin/4/img/list`, {
      method: 'put',
      headers: { Authorization: data.adminAuth },
      body: buffer,
    });
    assert.strictEqual(response.status, 403);
  });
});

describe('Artwork unrevealed', () => {
  it('description, location and title on unrevealed work', async () => {
    const { workId } = await createBurnToReveal(1, {
      revealtimestamp: 7982150400,
      prerevealprice: '700000000000000000',
      prerevealrawdescription: { en: 'prereveal desc' },
    });
    const tag = `tag${Date.now()}`;
    let response = await fetch(`${testConf.server}/work/${workId}`);
    assert.strictEqual(response.status, 200);
    let work = await response.json();
    assert.strictEqual(work.name, undefined);
    assert.strictEqual(work.revealtimestamp, 7982150400);
    assert.strictEqual(work.prerevealprice, '700000000000000000');
    assert.strictEqual(work.description, '<p>prereveal desc</p>\n');
    assert.strictEqual(work.lat, undefined);
    assert.strictEqual(work.long, undefined);
    tagSvc.addArtworkTag(workId, tag);
    response = await fetch(`${testConf.server}/tags/${tag}/works`);
    assert.strictEqual(response.status, 200);
    ({ works: [work] } = await response.json());
    assert.strictEqual(work.name, '???');
    assert.strictEqual(work.revealtimestamp, 7982150400);
    assert.strictEqual(work.prerevealprice, '700000000000000000');
    assert.strictEqual(work.description, undefined);
    assert.strictEqual(work.lat, undefined);
    assert.strictEqual(work.long, undefined);
  });
});
