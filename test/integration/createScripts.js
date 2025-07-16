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
    assert.strictEqual(work.timestamp, 1637625600);
    assert.strictEqual(work.artists.length, 1);
    assert.strictEqual(work.artists[0].name, 'Lady K');
    assert.strictEqual(work.editions.length, 1);
    assert.strictEqual(work.editions[0].burns.length, 2);
    assert.strictEqual(work.editions[0].exclusivepreviews.length, 6);
    assert.match(
      work.editions[0].exclusivepreviews[5].thumburl,
      /-05_peinture_a_lhuile.webp$/,
    );
    const editionId = work.editions[0].id;
    const editionFolder = path.join(config.asset.folder, 'img', 'edition');
    const editionImg = path.join(editionFolder, `${editionId}.webp`);
    let hash = await hashfile(editionImg);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      hash,
      '35f80118043ae64ee32856d5b22aa02ec0d4c50944fa478b80ad2e4e7a3ebbfe',
    );
    const appImg = path.join(editionFolder, `${work.editions[0].id}-app.webp`);
    hash = await hashfile(appImg);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      hash,
      '01bce1bb23ad7560bf245d41ec39a1d4169074ba71900df396a88d734079d8dd',
    );
    const burnFolder = path.join(config.asset.folder, 'img', 'burn', editionId);
    const burnOneImg = path.join(burnFolder, '1.webp');
    hash = await hashfile(burnOneImg);
    assert.strictEqual(
      hash,
      'b115202a7beaa26fa5ca669d708692733a321921137ec93bfe9f6a4fd6477b44',
    );
    const burnTwoImg = path.join(burnFolder, '2.webp');
    hash = await hashfile(burnTwoImg);
    assert.strictEqual(
      hash,
      '0ab196db9db5a5ac2e91320ad74f7e1af3d435c02a16793c097dfef001cff1b1',
    );
    const [rows] = await sql.query(
      'SELECT rank, specific_img FROM burn WHERE edition_id=? ORDER BY RANK',
      [editionId],
    );
    assert.strictEqual(rows.length, 2);
    assert.strictEqual(rows[0].rank, 1);
    assert.strictEqual(rows[0].specific_img, 1);
    assert.strictEqual(rows[1].rank, 2);
    assert.strictEqual(rows[1].specific_img, 0);
  }).timeout(14000);

  it('creates AEB on contract 2', async () => {
    const [[{ id }]] = await sql.query('SELECT MAX(id) id FROM artwork');
    spawnSync(
      'node',
      ['scripts/createAEB.js', 'sample-metadata/artworks/ladyper/'],
      { stdio: 'inherit' },
    );
    const work = await artworkSvc.getArtworkById(id + 1);
    assert.strictEqual(work.name, 'Lady K at perrotin');
    assert.strictEqual(work.dns, 'perrotin.com');
    assert.strictEqual(work.timestamp, undefined);
    assert.strictEqual(work.editions.length, 1);
    assert.strictEqual(work.editions[0].burns.length, 1);
    assert.strictEqual(
      work.editions[0].infiniteSupplyPrice,
      '1970000000000000000000',
    );
  }).timeout(11000);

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
    assert.strictEqual(work.name, 'Le marin penseur');
    assert.match(work.description.fr, /Des photos du making of/);
    assert.strictEqual(work.editions.length, 2);
    assert.strictEqual(work.editions[0].total, 1);
    assert.match(work.editions[0].profileimg, /https:.*img\/edition\/.*\.webp/);
    assert.strictEqual(work.editions[1].total, 8);
    assert.strictEqual(work.editions[1].profileimg, undefined);
    const [rowsPB] = await sql.query(
      'SELECT * FROM pending_burn WHERE artwork_id=? ORDER BY artwork_rank',
      [id + 1],
    );
    assert.strictEqual(rowsPB.length, 9);
    assert.strictEqual(rowsPB[0].specific_img, 0);
    assert.strictEqual(rowsPB[4].artwork_rank, 5);
    assert.strictEqual(rowsPB[4].specific_img, 1);
    const prerevealList = path.join(
      config.asset.folder,
      'img',
      'unrevealed',
      `${id + 1}-list.webp`,
    );
    let hash = await hashfile(prerevealList);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      hash,
      '807a3fbfb54c71e3209abfbfe480f76b1dc7f1a07bd16928472d3bb10e855607',
    );
    const prereveal = path.join(
      config.asset.folder,
      'img',
      'unrevealed',
      `${id + 1}.webp`,
    );
    hash = await hashfile(prereveal);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      hash,
      '75c10c37f5938d907a0facbd7622e61d50512cb3b7d49834bcb4ce043aa53eaf',
    );
    const burnOneFile = path.join(
      config.asset.folder,
      'img',
      'unrevealed',
      `${id + 1}`,
      '1.webp',
    );
    hash = await hashfile(burnOneFile);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      hash,
      'b039532bef9bb81545f6af28360b7f5b1b2a9012a188bab9801db3193a3f2c50',
    );
    const burnFiveFile = path.join(
      config.asset.folder,
      'img',
      'unrevealed',
      `${id + 1}`,
      '5.webp',
    );
    hash = await hashfile(burnFiveFile);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      hash,
      '2ed9f4e9ee95de2635f4536fad09ac102ea3ef72c0e172eed9f5821cf8aec702',
    );
  }).timeout(19000);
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
      ['scripts/createEdition.js', (wid + 1).toString(),
        'sample-metadata/artworks/ladyk-demo/1'],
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
    //  Two from the folder and one from the script.
    assert.strictEqual(work.editions[0].burns.length, 3);
  }).timeout(14000);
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
  }).timeout(3000);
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
    const dir = path.join(config.asset.folder, 'img', 'tag', 'wallburners.art');
    const tagImg = path.join(dir, 'collec écris à Paris.jpg');
    const hash = await hashfile(tagImg);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      hash,
      'f04c1fddd49e6cf00a6a08d5e0a24299b4dd5f2a3d288a62f639d2f0adc27c03',
    );
  }).timeout(3000);
});
