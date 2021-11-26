const path = require('path');
const fs = require('fs');
const assert = require('assert');
const { exec } = require('child_process');

const sql = require('../../utils/db');
const assetSvc = require('../../services/AssetService');
const config = require('../../config');

const hashfile = require('../helpers/hashfile');

describe('AssetService', () => {
  before(async () => {
    await sql.query('DELETE FROM asset WHERE edition_id = 4');
    await sql.query('DELETE FROM edition WHERE id = 4');
    await sql.query(`INSERT INTO edition (id, artwork_id, description)
                     VALUES (4, 1, '{"en":"description for edition"}')`);
    await exec(`rm ${config.asset.folder}/img/edition/4.jpg`);
    await exec(`rm ${config.asset.folder}/private/4/*`);
  });

  it('set default image', async () => {
    const src = path.join(config.asset.folder, 'private/1', 'balloon.jpg');
    await assetSvc.setBurnAsset(
      4,
      assetSvc.ASSET_TYPE.DEFAULT_IMG,
      'balloon',
      fs.createReadStream(src),
    );
    const sourceFileHash = await hashfile(src);
    const clearAsset = path.join(config.asset.folder, 'private/4/balloon.jpg');
    const copiedFileHash = await hashfile(clearAsset);
    assert.strictEqual(sourceFileHash, copiedFileHash);
    try {
      await fs.promises.access(`${config.asset.folder}/img/edition/4.jpg`);
    } catch (err) {
      assert.fail('No default image created.');
    }
    const [row] = await sql.query(
      'SELECT * FROM asset WHERE edition_id=4 AND name="balloon.jpg"',
    );
    assert.strictEqual(row.length, 1);
    assert.strictEqual(row[0].edition_id, 4);
    assert.strictEqual(row[0].type, 'default-img');
    assert.strictEqual(row[0].name, 'balloon.jpg');
  });

  it('set video', async () => {
    const src = path.join(config.asset.folder, 'private/1/shred-balloon.mp4');
    await assetSvc.setBurnAsset(
      4,
      assetSvc.ASSET_TYPE.VIDEO,
      'shred-balloon',
      fs.createReadStream(src),
    );
    const sourceFileHash = await hashfile(src);
    const clearAsset = path.join(
      config.asset.folder,
      'private/4/shred-balloon.mp4',
    );
    const copiedFileHash = await hashfile(clearAsset);
    assert.strictEqual(sourceFileHash, copiedFileHash);
    const [row] = await sql.query(
      'SELECT * FROM asset WHERE edition_id=4 AND name="shred-balloon.mp4"',
    );
    assert.strictEqual(row.length, 1);
    assert.strictEqual(row[0].type, 'video');
  });
});
