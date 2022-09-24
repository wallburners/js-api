import assert from 'assert';
import path from 'path';
import { spawnSync } from 'child_process';

import config from '../../config.js';
import sql from '../../utils/db.js';
import artworkSvc from '../../services/ArtworkService.js';

import hashfile from '../helpers/hashfile.js';

describe('Running createAEB script', () => {
  it('creates artwork, edition and burn', async () => {
    const [[{ id }]] = await sql.query('SELECT MAX(id) id FROM artwork');
    spawnSync(
      'node',
      ['scripts/createAEB.js', 'sample-metadata/artworks/ladyk-demo/'],
      { stdio: 'inherit' },
    );
    const work = await artworkSvc.getArtworkById(id + 1);
    assert.strictEqual(work.name, 'Lady K - demo');
    assert.strictEqual(work.lat, 48.9492670);
    assert.strictEqual(work.editions.length, 1);
    assert.strictEqual(work.editions[0].burns.length, 1);
    const editionFolder = path.join(config.asset.folder, 'img', 'edition');
    const editionImg = path.join(editionFolder, `${work.editions[0].id}.jpg`);
    let hash = await hashfile(editionImg);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      hash,
      '27450e5923600cd6fbbbbeeff550f10a95ac006c321d168c3c83d703fc8eec86',
    );
    const appImg = path.join(editionFolder, `${work.editions[0].id}-app.jpg`);
    hash = await hashfile(appImg);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      hash,
      '57a4ed77787603338d7bb9194f5da96937d88177cf445ca8287973a4bdb34de8',
    );
  }).timeout(10000);

  it('creates work, edition and pending burn', async () => {
    const [[{ id }]] = await sql.query('SELECT MAX(id) id FROM artwork');
    spawnSync(
      'node',
      ['scripts/createAEB.js', 'sample-metadata/artworks/marin-penseur/'],
      { stdio: 'inherit' },
    );
    const [[row]] = await sql.query(
      'SELECT name, latitude FROM artwork WHERE id=?',
      [id + 1],
    );
    assert.strictEqual(row.name, 'Le marin penseur');
    assert.strictEqual(row.latitude, 426297920);
    const work = await artworkSvc.getArtworkById(id + 1);
    assert.strictEqual(work.name, undefined);
    assert.strictEqual(work.lat, undefined);
    assert.match(work.description.fr, /Des photos du making of/);
    assert.strictEqual(work.editions.length, 2);
    assert.strictEqual(work.editions[0].total, 1);
    assert.strictEqual(work.editions[1].total, 8);
    const [rowsPB] = await sql.query(
      'SELECT * FROM pending_burn WHERE artwork_id=?',
      [id + 1],
    );
    assert.strictEqual(rowsPB.length, 9);
    const prereveal = path.join(
      config.asset.folder,
      'img',
      'unrevealed',
      `${id + 1}-list.webp`,
    );
    const hash = await hashfile(prereveal);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      hash,
      '049ea92a92895267fb42f851a09137a65232ee423eba15c6d84d3490bafa6992',
    );
  }).timeout(10000);
});

describe('Running createArtwork/Edition/Burn script', () => {
  it('creates artwork, edition and burn with 3 scripts', async () => {
    const [[{ wid }]] = await sql.query('SELECT MAX(id) wid FROM artwork');
    const [[{ eid }]] = await sql.query('SELECT MAX(id) eid FROM edition');
    spawnSync(
      'node',
      ['scripts/createArtwork.js', 'petite robe verte', 'description fr',
        'en description', '426297920', '426297920', '2021-06-01',
        'sample-assets/blue-tfm.jpg', 'sample-assets/red-tfm.png'],
      { stdio: 'inherit' },
    );
    spawnSync(
      'node',
      ['scripts/createEdition.js', (wid + 1).toString(), 'edition fr',
        'edition en', 'sample-metadata/artworks/ladyk-demo/1/main.png',
        'sample-metadata/artworks/ladyk-demo/1/01_detail.png'],
      { stdio: 'inherit' },
    );
    spawnSync(
      'node',
      ['scripts/createBurn.js', (eid + 1).toString(),
        'sample-metadata/artworks/ladyk-demo/1/01_authent.pdf'],
      { stdio: 'inherit' },
    );
    const work = await artworkSvc.getArtworkById(wid + 1);
    assert.strictEqual(work.name, 'petite robe verte');
    assert.strictEqual(work.lat, 42.6297920);
    assert.strictEqual(work.editions.length, 1);
    assert.strictEqual(work.editions[0].burns.length, 1);
  }).timeout(10000);
});

describe('Running createArtist script', () => {
  it('creates work, edition and pending burn', async () => {
    const [[{ id }]] = await sql.query('SELECT MAX(id) id FROM artist');
    spawnSync(
      'node',
      ['scripts/createArtist.js', 'sample-metadata/artist/ladyK/'],
      { stdio: 'inherit' },
    );
    const [[row]] = await sql.query(
      'SELECT name FROM artist WHERE id=?',
      [id + 1],
    );
    assert.strictEqual(row.name, 'Lady K');
  });
});

describe('Running createCollection script', () => {
  it('creates collection', async () => {
    await sql.query('DELETE FROM tag WHERE tag=?', ['collec écris à Paris']);
    spawnSync(
      'node',
      ['scripts/createCollection.js',
        'sample-metadata/collections/Writing-in-Paris'],
      { stdio: 'inherit' },
    );
    const [[row]] = await sql.query(
      'SELECT name FROM tag WHERE tag=?',
      ['collec écris à Paris'],
    );
    assert.strictEqual(row.name, 'Writing in Paris');
  });
});
