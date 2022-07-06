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
