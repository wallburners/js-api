import path from 'path';
import fs from 'fs';
import assert from 'assert';

import assetSvc from '../../services/AssetService.js';
import config from '../../config.js';

import hashfile from '../helpers/hashfile.js';
import createBurnToReveal from '../helpers/createBurnToReveal.js';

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
    // See WARNING above
    assert.strictEqual(
      imgHash,
      '245ed17cb60c2ffe34557a7a2fd945bcf8d2242e8c2de2ae73fc107589adaeed',
    );
  });

  it('set burn image for unique', async () => {
    await assetSvc.buildBurnImg(3, 2, 'unique', 'wallburners.art');
    const img = path.join(config.asset.folder, 'img', 'burn', '3', '2.jpg');
    const imgHash = await hashfile(img);
    // See WARNING above
    assert.strictEqual(
      imgHash,
      '41c5a0ffc0cf94e2c8ed868ee0ba882327e07571a6c646b1b17b9a3925fb9141',
    );
  });

  it('set burn base image instead of default one', async () => {
    const baseImg = path.join(config.asset.folder, 'img', 'edition', '3.jpg');
    await assetSvc.setBaseBurnImg(1, fs.createReadStream(baseImg));
    const img = path.join(config.asset.folder, 'img', 'burn', '1', '1.jpg');
    const imgHash = await hashfile(img);
    // Burn images are automatically rebuilt when you change the base image.
    // See WARNING above
    assert.strictEqual(
      imgHash,
      '550a2103a893e419294113243efd982dd2c2a62802c8695e11d35dcba44a5e71',
    );
    // Restore back original file in after
  });

  after(() => {
    fs.rmSync(
      path.join(config.asset.folder, 'img', 'burn', '1.jpg'),
      { force: true },
    );
  });
});

describe('Unrevealed burn image', () => {
  it('set burn image', async () => {
    const { workId } = await createBurnToReveal();
    const artImg = path.join(
      config.asset.folder,
      'blue-tfm.jpg',
    );
    const img = path.join(
      config.asset.folder,
      'img',
      'unrevealedburn',
      workId.toString(),
      '1.jpg',
    );
    const baseBurnImg = path.join(
      config.asset.folder,
      'img',
      'unrevealedburn',
      `${workId}.jpg`,
    );
    if (fs.existsSync(baseBurnImg)) {
      fs.unlinkSync(baseBurnImg);
    }
    await assetSvc.setShortArtworkImg(workId, fs.createReadStream(artImg));
    await assetSvc.buildUnrevealedBurnImg(workId, 1, 'wallburners.art');
    const imgHash = await hashfile(img);
    // See WARNING above
    assert.strictEqual(
      imgHash,
      '135b9733034078f5efe92578e3e5d985fde59bdd5dc821536b46c60c3e6a6ae2',
    );
  });

  it('use base image instead of default one', async () => {
    const { workId } = await createBurnToReveal();
    const baseImg = path.join(config.asset.folder, 'img', 'edition', '3.jpg');
    await assetSvc.setBaseUnrevealedBurnImg(
      workId,
      fs.createReadStream(baseImg),
    );
    const img = path.join(
      config.asset.folder,
      'img',
      'unrevealedburn',
      workId.toString(),
      '1.jpg',
    );
    const imgHash = await hashfile(img);
    // Burn images are automatically rebuilt when you change the base image.
    // See WARNING above
    assert.strictEqual(
      imgHash,
      '1235216dbff42cd1666447ade04a0dd7531eb6cde8cb3a951ffdfd5d21b281d6',
    );
  });
});
