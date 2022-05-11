import assert from 'assert';
import path from 'path';
import { exec } from 'child_process';

import assetSvc from '../../services/AssetService.js';

import hashfile from '../helpers/hashfile.js';

import config from '../../config.js';

import data from '../helpers/data.js';

describe('avatar', () => {
  it('set default image', async () => {
    await assetSvc.buildDefaultCollectorImg(
      4242,
      data.founderAccount,
      'wallburners.art',
    );
    const img = path.join(config.asset.folder, 'img', 'collector', '4242.jpg');
    const imgHash = await hashfile(img);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      imgHash,
      '46133428892fc9428770a79d4a6751ad8159652c326ec4c6a83823b9a7a74feb',
    );
  });

  after(async () => {
    await exec(`rm ${config.asset.folder}/img/collector/4242.*`);
  });
});
