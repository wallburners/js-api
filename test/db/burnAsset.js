import path from 'path';
import assert from 'assert';

import assetSvc from '../../services/AssetService.js';
import config from '../../config.js';

import hashfile from '../helpers/hashfile.js';

describe('Prepare burn image', () => {
  it('set burn image for wide image', async () => {
    await assetSvc.buildBurnImg(1, 1, 3);
    const img = path.join(config.asset.folder, 'img', 'burn', '1', '1.jpg');
    const imgHash = await hashfile(img);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      imgHash,
      '70113060a24c6447e71e4072a5a8f4fb967c5c3b1accc74c48bbba77808920f1',
    );
  });

  it('set burn image for narrow image', async () => {
    await assetSvc.buildBurnImg(3, 1, 2);
    const img = path.join(config.asset.folder, 'img', 'burn', '3', '1.jpg');
    const imgHash = await hashfile(img);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      imgHash,
      '44bc919e1e8acef708bef55eaed668e81f9be16464efdb894a9afcbf40c321a3',
    );
  });
});
