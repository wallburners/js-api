import path from 'path';
import fs from 'fs';
import assert from 'assert';

import assetSvc from '../../services/AssetService.js';
import imgSvc from '../../services/ImgService.js';
import burnSvc from '../../services/BurnService.js';
import config from '../../config.js';

import hashfile from '../helpers/hashfile.js';
import createBurnToReveal from '../helpers/createBurnToReveal.js';
import createBurn from '../helpers/createBurn.js';
import data from '../helpers/data.js';

describe('Edition img change', () => {
  it('Change image used to build burns', async () => {
    const { editionId } = await createBurn();
    const src = path.join(config.asset.folder, 'private', '1', 'balloon.jpg');
    await assetSvc.setAsset(
      editionId,
      'ball',
      fs.createReadStream(src),
      undefined,
      undefined,
      undefined,
      true,
    );
    await imgSvc.setEditionImg(editionId, fs.createReadStream(src));
    const img = path.join(
      config.asset.folder,
      'img',
      'burn',
      editionId,
      '1.webp',
    );
    const imgStat = fs.statSync(img);
    assert.ok((new Date().getTime()) - imgStat.mtimeMs < 100);
    const src2 = path.join(config.asset.folder, 'private', '2', 'main.png');
    await imgSvc.setEditionImg(editionId, fs.createReadStream(src2));
    const imgStat2 = fs.statSync(img);
    assert.ok(imgStat2.mtimeMs > imgStat.mtimeMs);
  }).timeout(3000);

  it('Changing main asset does not trigger rebuild', async () => {
    const { editionId } = await createBurn();
    const src = path.join(config.asset.folder, 'private', '1', 'balloon.jpg');
    await assetSvc.setAsset(
      editionId,
      'ball',
      fs.createReadStream(src),
      undefined,
      undefined,
      undefined,
      true,
    );
    await imgSvc.setEditionImg(editionId, fs.createReadStream(src));
    const img = path.join(
      config.asset.folder,
      'img',
      'burn',
      editionId,
      '1.webp',
    );
    const imgHash = await hashfile(img);
    const src2 = path.join(config.asset.folder, 'private', '2', 'main.png');
    await assetSvc.setAsset(
      editionId,
      'ball',
      fs.createReadStream(src2),
      undefined,
      undefined,
      undefined,
      true,
    );
    const imgHash2 = await hashfile(img);
    // Should not impact the burn image
    assert.strictEqual(imgHash, imgHash2);
  });
});

describe('Burn creation', () => {
  it('Default image', async () => {
    // 2 to avoid changing rareness
    const { editionId } = await createBurn(2);
    const src = path.join(config.asset.folder, 'private', '1', 'balloon.jpg');
    await imgSvc.setEditionImg(editionId, fs.createReadStream(src));
    const img = path.join(
      config.asset.folder,
      'img',
      'burn',
      editionId,
      '1.webp',
    );
    const imgStat = fs.statSync(img);
    assert.ok((new Date().getTime()) - imgStat.mtimeMs < 100);
    await burnSvc.createBurn(editionId);
    const img3 = path.join(
      config.asset.folder,
      'img',
      'burn',
      editionId,
      '3.webp',
    );
    const img3Stat = fs.statSync(img3);
    const imgStat2 = fs.statSync(img);
    // Third burn image has been built
    assert.ok((new Date().getTime()) - img3Stat.mtimeMs < 100);
    // But not the image for the first bunr
    assert.strictEqual(imgStat2.mtimeMs, imgStat.mtimeMs);
  });

  it('Specific image', async () => {
    const { editionId } = await createBurn(2);
    const src = path.join(config.asset.folder, 'private', '1', 'balloon.jpg');
    await imgSvc.setEditionImg(editionId, fs.createReadStream(src));
    const img = path.join(
      config.asset.folder,
      'img',
      'burn',
      editionId,
      '1.webp',
    );
    const imgStat = fs.statSync(img);
    await imgSvc.setEditionImg(editionId, fs.createReadStream(src));
    const imgStat2 = fs.statSync(img);
    assert.ok(imgStat2.mtimeMs > imgStat.mtimeMs);
    await burnSvc.createBurn(editionId);
    const img3 = path.join(
      config.asset.folder,
      'img',
      'burn',
      editionId,
      '3.webp',
    );
    const img3Stat = fs.statSync(img3);
    const imgStat3 = fs.statSync(img);
    // Third burn image has been built
    assert.ok((new Date().getTime()) - img3Stat.mtimeMs < 100);
    // But not the image for the first burn
    assert.strictEqual(imgStat3.mtimeMs, imgStat2.mtimeMs);
  });

  it('Rareness change', async () => {
    const { editionId } = await createBurn();
    const src = path.join(config.asset.folder, 'private', '1', 'balloon.jpg');
    await imgSvc.setEditionImg(editionId, fs.createReadStream(src));
    const img = path.join(
      config.asset.folder,
      'img',
      'burn',
      editionId,
      '1.webp',
    );
    const imgStat = fs.statSync(img);
    const imgHash = await hashfile(img);
    assert.ok((new Date().getTime()) - imgStat.mtimeMs < 100);
    await burnSvc.createBurn(editionId);
    const imgStat2 = fs.statSync(img);
    const imgHash2 = await hashfile(img);
    // First image changed
    assert.ok(imgStat2.mtimeMs > imgStat.mtimeMs);
    assert.ok(imgHash2 !== imgHash);
  });

  it('Unrevealed - not on rareness change', async () => {
    const { workId } = await createBurnToReveal();
    const src = path.join(config.asset.folder, 'private', '1', 'balloon.jpg');
    await imgSvc.setUnrevealedWorkImg(workId, fs.createReadStream(src));
    const img = path.join(
      config.asset.folder,
      'img',
      'unrevealed',
      workId.toString(),
      '1.webp',
    );
    const imgStat = fs.statSync(img);
    const imgHash = await hashfile(img);
    assert.ok((new Date().getTime()) - imgStat.mtimeMs < 100);
    //   Goes from 1 to 2, but this is not synonym of rareness change
    //  for unrevealed burns
    await burnSvc.createUnrevealedBurn(data.wbCId, workId);
    const imgStat2 = fs.statSync(img);
    const imgHash2 = await hashfile(img);
    assert.strictEqual(imgStat2.mtimeMs, imgStat.mtimeMs);
    assert.strictEqual(imgHash2, imgHash);
    const img2 = path.join(
      config.asset.folder,
      'img',
      'unrevealed',
      workId.toString(),
      '2.webp',
    );
    const img2Stat = fs.statSync(img2);
    assert.ok(img2Stat.mtimeMs > imgStat.mtimeMs);
  });
});
