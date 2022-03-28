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
      '1afa0ae23519d3bdde283205ed7ad51371792eef0669152cafafa5f958690459',
    );
  });

  it('set burn image for narrow image', async () => {
    await assetSvc.buildBurnImg(3, 1, 2);
    const img = path.join(config.asset.folder, 'img', 'burn', '3', '1.jpg');
    const imgHash = await hashfile(img);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      imgHash,
      '0f2c7c31b14516e00b1158f402c5e44b5731b02a154c2e4fe69bfc7f27885788',
    );
  });
});
