import assert from 'assert';
import path from 'path';
import { spawnSync } from 'child_process';

import sql from '../../utils/db.js';

import config from '../../config.js';

import createBurn from '../helpers/createBurn.js';
import hashfile from '../helpers/hashfile.js';

describe('Script setBurnImg', () => {
  it('Sets a specific image for a burn', async () => {
    const { editionId, ranks: [rank] } = await createBurn();
    spawnSync(
      'node',
      ['scripts/setBurnImg.js', editionId, rank, 'sample-assets/blue-tfm.jpg'],
      { stdio: 'inherit' },
    );
    const [rows] = await sql.query(
      'SELECT specific_img FROM burn WHERE edition_id=? AND rank=?',
      [editionId, rank],
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].specific_img, 1);
    const burnFolder = path.join(config.asset.folder, 'img', 'burn', editionId);
    const burnImg = path.join(burnFolder, '1.webp');
    const hash = await hashfile(burnImg);
    assert.strictEqual(
      hash,
      'b115202a7beaa26fa5ca669d708692733a321921137ec93bfe9f6a4fd6477b44',
    );
  }).timeout(4000);
});
