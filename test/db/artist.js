import assert from 'assert';
import path from 'path';
import fs from 'fs';

import sql from '../../utils/db.js';

import assetSvc from '../../services/AssetService.js';
import artistSvc from '../../services/ArtistService.js';
import tagSvc from '../../services/TagService.js';

import config from '../../config.js';

import hashfile from '../helpers/hashfile.js';

describe('Artist creation', () => {
  it('creates an artist, sets image, social and tag', async () => {
    const [rows] = await sql.query('SELECT MAX(id) maxId FROM artist');
    assert.strictEqual(rows.length, 1);
    const { maxId } = rows[0];
    let artist = await artistSvc.createArtist({
      name: 'Michel A.',
      description: { en: 'Ninja turtle when not painting.' },
      dns: 'wallburners.art',
    });
    await tagSvc.addArtistTag(artist.id, 'pizza eater');
    artist = await artistSvc.setSocialMedia(artist.id, 'discord', '2029089238');
    assert.strictEqual(artist.id, maxId + 1);
    assert.strictEqual(artist.dns, 'wallburners.art');
    assert.strictEqual(artist.name, 'Michel A.');
    assert.strictEqual(
      artist.description.en,
      'Ninja turtle when not painting.',
    );
    assert.strictEqual(artist.social.discord, '2029089238');
    assert.strictEqual(artist.tags.length, 1);
    assert.strictEqual(artist.tags[0], 'pizza eater');
    const src = path.join(config.asset.folder, 'private', '1', 'balloon.jpg');
    await assetSvc.setArtistImg(artist.id, fs.readFileSync(src));
    const dst = path.join(
      config.asset.folder,
      'img',
      'artist',
      `${artist.id}.jpg`,
    );
    const hash = await hashfile(dst);
    assert.strictEqual(
      hash,
      'd85aead246d9401ca8d89b621ea14dec223f760bb76016846f394e5b3836c09c',
    );
  });
});

describe('findArtist', () => {
  it('gets short info for bank@wb', async () => {
    const artistArray = await artistSvc.getArtistShortByTerm(
      'bank',
      ['wallburners.art'],
      10,
      0,
    );
    assert.strictEqual(artistArray.length, 1);
    const [artist] = artistArray;
    assert.strictEqual(artist.id, 1);
    assert.match(artist.img, /^http.*/);
    assert.match(artist.img, /^.*img\/artist\/1.jpg/);
    assert.strictEqual(artist.name, 'Banksy');
    assert.strictEqual(artist.tags.length, 2);
    assert.ok(artist.tags.includes('england'));
    assert.ok(artist.tags.includes('anonymous'));
  });

  it('gets short info for bank@perrotin', async () => {
    const artistArray = await artistSvc.getArtistShortByTerm(
      'bank',
      ['perrotin.com'],
      10,
      0,
    );
    assert.strictEqual(artistArray.length, 1);
    const [artist] = artistArray;
    assert.strictEqual(artist.id, 3);
    assert.strictEqual(artist.name, 'Ze bank robber');
    assert.strictEqual(artist.tags.length, 0);
  });

  it('limit and offset', async () => {
    let artistArray = await artistSvc.getArtistShortByTerm(
      'bank',
      ['perrotin.com', 'wallburners.art'],
      1,
      0,
    );
    assert.strictEqual(artistArray.length, 1);
    artistArray = await artistSvc.getArtistShortByTerm(
      'bank',
      ['perrotin.com', 'wallburners.art'],
      10,
      1,
    );
    assert.strictEqual(artistArray.length, 1);
  });

  it('No dns provided throws exception ', async () => {
    try {
      await artistSvc.getArtistShortByTerm(
        'bank',
        [],
        10,
        0,
      );
      assert.fail('Should not get list of artists without dns to rescrict');
    } catch (e) {
      assert.strictEqual(e.message, 'List of domains is mandatory');
    }
  });
});
