import assert from 'assert';
import path from 'path';
import fs from 'fs';

import sql from '../../utils/db.js';

import assetSvc from '../../services/AssetService.js';
import curatorSvc from '../../services/CuratorService.js';

import config from '../../config.js';

import hashfile from '../helpers/hashfile.js';

describe('Curator creation', () => {
  it('creates a curator and sets its image', async () => {
    const [rows] = await sql.query('SELECT MAX(id) maxId FROM curator');
    assert.strictEqual(rows.length, 1);
    const { maxId } = rows[0];
    let curator = await curatorSvc.createCurator({
      name: 'Super curator',
      dns: 'wallburners.art',
      description: { fr: 'Un curateur d\'exception', en: 'A great curator' },
    });
    curator = await curatorSvc.setSocialMedia(
      curator.id,
      'linkedin',
      'curator',
    );
    assert.strictEqual(curator.id, maxId + 1);
    assert.strictEqual(curator.name, 'Super curator');
    assert.strictEqual(curator.dns, 'wallburners.art');
    assert.strictEqual(curator.description.en, 'A great curator');
    assert.strictEqual(curator.social.linkedin, 'curator');
    const src = path.join(config.asset.folder, 'private', '1', 'balloon.jpg');
    await assetSvc.setCuratorImg(curator.id, fs.readFileSync(src));
    const dst = path.join(
      config.asset.folder,
      'img',
      'curator',
      `${curator.id}.jpg`,
    );
    const hash = await hashfile(dst);
    assert.strictEqual(
      hash,
      'd85aead246d9401ca8d89b621ea14dec223f760bb76016846f394e5b3836c09c',
    );
  });
});
