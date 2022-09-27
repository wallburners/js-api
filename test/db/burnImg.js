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
    const img = path.join(config.asset.folder, 'img', 'burn', '1', '1.webp');
    const imgHash = await hashfile(img);
    // Expected value was calculated after visualizing image once
    // ON PREPROD (to have the right fonts because dev is not running
    // alpine). So, even if it does not look very good in dev it's OK
    // to have the value run in dev here.
    //  Expected to break if CI is not on same env as dev (different
    // value because different Os => different fonts).
    assert.strictEqual(
      imgHash,
      'd2b2de36df875b009a5102d5c8a71e3b0af282a5bcc628124b994981ff468559',
    );
  });

  it('set burn image for narrow image', async () => {
    await imgSvc.buildBurnImg(3, 1, 'ultrarare', 'wallburners.art');
    const img = path.join(config.asset.folder, 'img', 'burn', '3', '1.webp');
    const imgHash = await hashfile(img);
    // See WARNING above
    assert.strictEqual(
      imgHash,
      '8024131acbdd49dc02ca28ab7fbe5a0367586f9cdf71c634913ebbf0412c30ea',
    );
  });

  it('set burn image for unique', async () => {
    await imgSvc.buildBurnImg(3, 2, 'unique', 'wallburners.art');
    const img = path.join(config.asset.folder, 'img', 'burn', '3', '2.webp');
    const imgHash = await hashfile(img);
    // See WARNING above
    assert.strictEqual(
      imgHash,
      'a94eed900acf99f5a2e5fdc4283c4f8b1cfa8689d245ec4a0654749456444425',
    );
  });

  it('No edition image => exception', async () => {
    try {
      await imgSvc.buildBurnImg(404404, 2, 'unique', 'wallburners.art');
      assert.fail('Managed to build burn image without edition image.');
    } catch (err) {
      assert.ok(
        err instanceof imgSvc.NoImgForEditionError,
        'Error thrown is not NoImgForEditionError',
      );
    }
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
      'unrevealed',
      workId.toString(),
      '1.webp',
    );
    const baseBurnImg = path.join(
      config.asset.folder,
      'img',
      'unrevealed',
      `${workId}.webp`,
    );
    if (fs.existsSync(baseBurnImg)) {
      fs.unlinkSync(baseBurnImg);
    }
    await imgSvc.setUnrevealedWorkImg(workId, fs.createReadStream(artImg));
    await imgSvc.buildUnrevealedBurnImg(workId, 1, 'wallburners.art');
    const imgHash = await hashfile(img);
    // See WARNING above
    assert.strictEqual(
      imgHash,
      '4270e137351b4042940947883d368c8a2e3f25188d99dc10771d7e162683b011',
    );
  });

  it('animated burn image', async () => {
    const { workId } = await createBurnToReveal();
    const artImg = path.join(
      config.asset.folder,
      'it-crowd.gif',
    );
    const img = path.join(
      config.asset.folder,
      'img',
      'unrevealed',
      workId.toString(),
      '1.webp',
    );
    const baseBurnImg = path.join(
      config.asset.folder,
      'img',
      'unrevealed',
      `${workId}.webp`,
    );
    if (fs.existsSync(baseBurnImg)) {
      fs.unlinkSync(baseBurnImg);
    }
    await imgSvc.setUnrevealedWorkImg(workId, fs.createReadStream(artImg));
    await imgSvc.buildUnrevealedBurnImg(workId, 1, 'wallburners.art');
    const imgHash = await hashfile(img);
    // See WARNING above
    assert.strictEqual(
      imgHash,
      'f1de9e023df71da100f971d5827196a1a8369b99b1a0069f673f6e7850b07217',
    );
  }).timeout(10000);

  it('No unrevealed work image => exception', async () => {
    try {
      await imgSvc.buildUnrevealedBurnImg(404404, 2, 'wallburners.art');
      assert.fail('Built unrevealed burn image without unrevealed work image.');
    } catch (err) {
      assert.ok(
        err instanceof imgSvc.NoImgForUnrevealedWorkError,
        'Error thrown is not NoImgForUnrevealedWorkError',
      );
    }
  });
});
