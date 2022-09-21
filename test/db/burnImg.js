import path from 'path';
import fs from 'fs';
import assert from 'assert';

import imgSvc from '../../services/ImgService.js';
import config from '../../config.js';

import hashfile from '../helpers/hashfile.js';
import createBurnToReveal from '../helpers/createBurnToReveal.js';

describe('Prepare burn image', () => {
  it('set burn image for wide image', async () => {
    await imgSvc.buildBurnImg(1, 1, 'rare', 'Wallburners.art');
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
      '2694a5f511000ba9c2f31f033dddef776dfb0653a567c26c9288cccadc9d25aa',
    );
  });

  it('set burn image for narrow image', async () => {
    await imgSvc.buildBurnImg(3, 1, 'ultrarare', 'wallburners.art');
    const img = path.join(config.asset.folder, 'img', 'burn', '3', '1.jpg');
    const imgHash = await hashfile(img);
    // See WARNING above
    assert.strictEqual(
      imgHash,
      '1a2a7b384875cc607f65dc09b515c16f979a34d8731ab54267b65297d475ca96',
    );
  });

  it('set burn image for unique', async () => {
    await imgSvc.buildBurnImg(3, 2, 'unique', 'wallburners.art');
    const img = path.join(config.asset.folder, 'img', 'burn', '3', '2.jpg');
    const imgHash = await hashfile(img);
    // See WARNING above
    assert.strictEqual(
      imgHash,
      '243f94b68bce3e94bfd70325d87c12a42203258a80511688a5f65b1f21846f77',
    );
  });

  it('set burn base image instead of default one', async () => {
    const baseImg = path.join(config.asset.folder, 'img', 'edition', '3.jpg');
    await imgSvc.setProfileImg(1, fs.createReadStream(baseImg));
    const img = path.join(config.asset.folder, 'img', 'burn', '1', '1.jpg');
    const imgHash = await hashfile(img);
    // Burn images are automatically rebuilt when you change the base image.
    // See WARNING above
    assert.strictEqual(
      imgHash,
      '13afb2e7b498e908aeb64aba39c58c6d78e7370e4fd45e873f2e30577a611566',
    );
    // Restore back original file in after just in case it would fail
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
    await imgSvc.setWorkListImg(workId, fs.createReadStream(artImg));
    await imgSvc.buildUnrevealedBurnImg(workId, 1, 'wallburners.art');
    const imgHash = await hashfile(img);
    // See WARNING above
    assert.strictEqual(
      imgHash,
      'e1831bf4d3d67751fde2d2d01680450714323c46a3e85c00bed5e64f177a1288',
    );
  });

  it('use base image instead of default one', async () => {
    const { workId } = await createBurnToReveal();
    const baseImg = path.join(config.asset.folder, 'img', 'edition', '3.jpg');
    await imgSvc.setUnrevealedProfileImg(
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
      'b079c1a338ea4f7f54df789fac58c792fdfc6b0ca53afdab65ecc84a57f9711b',
    );
  });
});
