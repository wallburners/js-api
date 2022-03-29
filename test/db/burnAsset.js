import path from 'path';
import assert from 'assert';

import assetSvc from '../../services/AssetService.js';
import config from '../../config.js';

import hashfile from '../helpers/hashfile.js';

describe('Prepare burn image', () => {
  it('set burn image for wide image', async () => {
    await assetSvc.buildBurnImg(1, 1, 'rare');
    const img = path.join(config.asset.folder, 'img', 'burn', '1', '1.jpg');
    const imgHash = await hashfile(img);
    // Expected value was calculated after visualizing image once
    // ON PREPROD (to have the right fonts because dev is not running
    // alpine). So, even if it does not look very good in dev it's OK
    // to have the value run in dev here.
    //  Expected to break if CI is not on same env as dev (different
    // value because different Os => different fonts).
    assert.strictEqual(
      imgHash,
      'fcdd9ca04110363c3ccf355c2448359878964acff72a3f8b93d77e7c0fcf265b',
    );
  });

  it('set burn image for narrow image', async () => {
    await assetSvc.buildBurnImg(3, 1, 'ultrarare');
    const img = path.join(config.asset.folder, 'img', 'burn', '3', '1.jpg');
    const imgHash = await hashfile(img);
    // Same comment as above.
    assert.strictEqual(
      imgHash,
      '419c1246cf8282d60d6b590c9a77e79a6faf3fe9e99015685740d8c044d9a172',
    );
  });

  it('set burn image for unique', async () => {
    await assetSvc.buildBurnImg(3, 2, 'unique');
    const img = path.join(config.asset.folder, 'img', 'burn', '3', '2.jpg');
    const imgHash = await hashfile(img);
    // Same comment as above.
    assert.strictEqual(
      imgHash,
      'aa6a42d9146aedb2b74b11ee75311265b008f3aef2395279f39afe920fae1d4a',
    );
  });
});
