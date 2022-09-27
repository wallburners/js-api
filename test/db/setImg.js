import path from 'path';
import fs from 'fs';
import assert from 'assert';

import imgSvc from '../../services/ImgService.js';
import config from '../../config.js';

import hashfile from '../helpers/hashfile.js';
import createBurn from '../helpers/createBurn.js';

const IMG_FOLDER = path.join(config.asset.folder, 'img');

describe('ImgService', () => {
  it('set unrevealed work list as animated gif', async () => {
    const animatedGif = path.join('sample-assets', 'it-crowd.gif');
    const img = path.join(IMG_FOLDER, 'unrevealed', '1-list.webp');
    if (fs.existsSync(img)) {
      fs.unlinkSync(img);
    }
    await imgSvc.setUnrevealedWorkListImg(1, fs.createReadStream(animatedGif));
    const imgHash = await hashfile(img);
    // Expected value was calculated after visualizing image once
    // ON PREPROD (to have the right fonts because dev is not running
    // alpine). So, even if it does not look very good in dev it's OK
    // to have the value run in dev here.
    //  Expected to break if CI is not on same env as dev (different
    // value because different Os => different fonts).
    assert.strictEqual(
      imgHash,
      '356662647035f3e29189bfb072b3e9b466ace5b5c7328e48155b02dcdda89e3e',
    );
  }).timeout(4000);

  it('edition pic is converted to JPEG and WEBP', async () => {
    const animatedGif = path.join('sample-assets', 'it-crowd.gif');
    const { editionId } = await createBurn();
    const imgJPEG = path.join(IMG_FOLDER, 'edition', `${editionId}.jpg`);
    const imgWEBP = path.join(IMG_FOLDER, 'edition', `${editionId}.webp`);
    [imgJPEG, imgWEBP].forEach((img) => {
      if (fs.existsSync(img)) {
        fs.unlinkSync(img);
      }
    });
    await imgSvc.setEditionImg(editionId, fs.createReadStream(animatedGif));
    // See above.
    let hash = await hashfile(imgJPEG);
    assert.strictEqual(
      hash,
      'bf41e18e0826d1961d039912273eb8aadb607d511d108c98d5721ae671f5d69b',
    );
    hash = await hashfile(imgWEBP);
    assert.strictEqual(
      hash,
      '08a2daff6f62c24f5de35b4fdd6cdd71a41bfe555b467d35816e61275bbd0c9e',
    );
  }).timeout(7000);

  it('work as animated gif', async () => {
    const { workId } = await createBurn();
    const animatedGif = path.join('sample-assets', 'it-crowd.gif');
    const img = path.join(IMG_FOLDER, 'artwork', `${workId}.webp`);
    if (fs.existsSync(img)) {
      fs.unlinkSync(img);
    }
    await imgSvc.setWorkImg(workId, fs.createReadStream(animatedGif));
    const imgHash = await hashfile(img);
    // See above.
    assert.strictEqual(
      imgHash,
      '373871adaefeffd61691c39a86c4e5f90fd628f088ba1034715d53c8deaeedc0',
    );
  }).timeout(11000);
});
