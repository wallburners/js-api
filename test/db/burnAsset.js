import path from 'path';
import assert from 'assert';

import assetSvc from '../../services/AssetService.js';
import config from '../../config.js';

import hashfile from '../helpers/hashfile.js';

describe('Prepare burn image', () => {
  it('set burn image for wide image', async () => {
    await assetSvc.buildBurnImg(1, 1, 'rare', 'Wallburners.art');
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
      '504ec03c8e58f51b8977b529e67ec2299bde1e2b1feb49a6190eec12c624b48c',
    );
  });

  it('set burn image for narrow image', async () => {
    await assetSvc.buildBurnImg(3, 1, 'ultrarare', 'wallburners.art');
    const img = path.join(config.asset.folder, 'img', 'burn', '3', '1.jpg');
    const imgHash = await hashfile(img);
    // Same comment as above.
    assert.strictEqual(
      imgHash,
      '245ed17cb60c2ffe34557a7a2fd945bcf8d2242e8c2de2ae73fc107589adaeed',
    );
  });

  it('set burn image for unique', async () => {
    await assetSvc.buildBurnImg(3, 2, 'unique', 'wallburners.art');
    const img = path.join(config.asset.folder, 'img', 'burn', '3', '2.jpg');
    const imgHash = await hashfile(img);
    // Same comment as above.
    assert.strictEqual(
      imgHash,
      '41c5a0ffc0cf94e2c8ed868ee0ba882327e07571a6c646b1b17b9a3925fb9141',
    );
  });
});
