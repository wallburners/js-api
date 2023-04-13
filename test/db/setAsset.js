import path from 'path';
import fs from 'fs';
import assert from 'assert';
import { exec } from 'child_process';

import sql from '../../utils/db.js';
import UnsupportedFormatError from '../../utils/UnsupportedFormatError.js';

import assetSvc from '../../services/AssetService.js';

import config from '../../config.js';

import hashfile from '../helpers/hashfile.js';

describe('AssetService', () => {
  before(async () => {
    await sql.query(`INSERT INTO edition (id, artwork_id, description)
                     VALUES (4, 1, '{"en":"description for edition"}')`);
    await sql.query(
      'INSERT INTO burn (edition_id, rank) VALUES (4, 1)',
    );
  });

  it('Default must be image', async () => {
    const src = path.join(
      config.asset.folder,
      'private/2/1-certificat-authent.pdf',
    );
    try {
      await assetSvc.setAsset(
        4,
        'main',
        fs.createReadStream(src),
        undefined,
        undefined,
        undefined,
        true,
      );
      assert.fail('Main asset must be an image.');
    } catch (err) {
      assert.ok(err instanceof UnsupportedFormatError);
    }
  });

  it('set default image', async () => {
    const src = path.join(config.asset.folder, 'private/1', 'balloon.jpg');
    await assetSvc.setAsset(
      4,
      'balloon',
      fs.createReadStream(src),
      undefined,
      undefined,
      undefined,
      true,
    );
    const sourceFileHash = await hashfile(src);
    const clearAsset = path.join(config.asset.folder, 'private/4/balloon.jpg');
    const copiedFileHash = await hashfile(clearAsset);
    assert.strictEqual(sourceFileHash, copiedFileHash);
    const mainImageFile = path.join(
      config.asset.folder,
      'img/edition/4-balloon.jpg',
    );
    const mainImageHash = await hashfile(mainImageFile);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      mainImageHash,
      '9ad3367334db8015e69118f426c0c8138c8920fcf0d64e8882f9ee93fef05f6a',
    );
    const editionFolder = path.join(config.asset.folder, 'img', 'edition');
    const editionFile = path.join(editionFolder, '4.jpg');
    assert.ok(!fs.existsSync(editionFile), 'File img/edition/4.jpg created');
    const appFile = path.join(editionFolder, '4-app.jpg');
    assert.ok(!fs.existsSync(appFile), 'File img/edition/4-app.jpg created');
    const [row] = await sql.query(
      'SELECT * FROM asset WHERE edition_id=4 AND name="balloon.jpg"',
    );
    assert.strictEqual(row.length, 1);
    assert.strictEqual(row[0].edition_id, 4);
    assert.strictEqual(row[0].type, 'default-img');
    assert.strictEqual(row[0].name, 'balloon.jpg');
    assert.strictEqual(row[0].mime, 'image/jpeg');
    assert.strictEqual(row[0].size_bytes, 1112745);
    assert.strictEqual(row[0].rank, 0);
    assert.strictEqual(row[0].specific_preview, 0);
  });

  it('set non-default image', async () => {
    const src = path.join(config.asset.folder, 'private/1', 'balloon.jpg');
    await assetSvc.setAsset(
      4,
      'another-balloon',
      fs.createReadStream(src),
    );
    const sourceFileHash = await hashfile(src);
    const clearAsset = path.join(
      config.asset.folder,
      'private',
      '4',
      'another-balloon.jpg',
    );
    const copiedFileHash = await hashfile(clearAsset);
    assert.strictEqual(sourceFileHash, copiedFileHash);
    const thumbnailFile = path.join(
      config.asset.folder,
      'img',
      'edition',
      '4-another-balloon.jpg',
    );
    const thumbnailHash = await hashfile(thumbnailFile);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      thumbnailHash,
      '9ad3367334db8015e69118f426c0c8138c8920fcf0d64e8882f9ee93fef05f6a',
    );
    const [row] = await sql.query(
      'SELECT * FROM asset WHERE edition_id=4 AND name="another-balloon.jpg"',
    );
    assert.strictEqual(row.length, 1);
    assert.strictEqual(row[0].edition_id, 4);
    assert.strictEqual(row[0].type, 'img');
    assert.strictEqual(row[0].name, 'another-balloon.jpg');
    assert.strictEqual(row[0].size_bytes, 1112745);
    assert.strictEqual(row[0].rank, 0);
    assert.strictEqual(row[0].specific_preview, 0);
  });

  it('set video', async () => {
    const src = path.join(config.asset.folder, 'private/1/shred-balloon.mp4');
    const thumbnail = path.join(config.asset.folder, 'private/1/shred-balloon.jpg');
    await assetSvc.setAsset(
      4,
      'shred-balloon',
      fs.createReadStream(src),
      fs.createReadStream(thumbnail),
      fs.createReadStream(src),
    );
    const sourceFileHash = await hashfile(src);
    const clearAsset = path.join(
      config.asset.folder,
      'private/4/shred-balloon.mp4',
    );
    const copiedFileHash = await hashfile(clearAsset);
    assert.strictEqual(sourceFileHash, copiedFileHash);
    const trailerFile = path.join(
      config.asset.folder,
      'img/edition/4-shred-balloon-trailer.mp4',
    );
    // Used the same file
    const copiedTrailerHash = await hashfile(trailerFile);
    assert.strictEqual(sourceFileHash, copiedTrailerHash);
    const thumbnailFile = path.join(
      config.asset.folder,
      'img/edition/4-shred-balloon.jpg',
    );
    const thumbnailHash = await hashfile(thumbnailFile);
    // Expected value was calculated after visualizing thumbnail once.
    assert.strictEqual(
      thumbnailHash,
      '4bfa07cb518a83c4c7d0c405b01153ead8e0f1acc9fdd24f739afd8e031ed855',
    );
    const [row] = await sql.query(
      'SELECT * FROM asset WHERE edition_id=4 AND name="shred-balloon.mp4"',
    );
    assert.strictEqual(row.length, 1);
    assert.strictEqual(row[0].rank, 0);
    assert.strictEqual(row[0].type, 'video');
    assert.strictEqual(row[0].mime, 'video/mp4');
    assert.strictEqual(row[0].size_bytes, 19498192);
    assert.strictEqual(row[0].specific_preview, 0);
  }).timeout(3000);

  it('set certificate', async () => {
    const src = path.join(
      config.asset.folder,
      'private/2/1-certificat-authent.pdf',
    );
    await assetSvc.setAsset(
      4,
      'certificat-auth',
      fs.createReadStream(src),
      undefined,
      undefined,
      1,
    );
    const sourceFileHash = await hashfile(src);
    const clearAsset = path.join(
      config.asset.folder,
      'private/4/1-certificat-auth.pdf',
    );
    const copiedFileHash = await hashfile(clearAsset);
    assert.strictEqual(sourceFileHash, copiedFileHash);
    const [row] = await sql.query(
      'SELECT * FROM asset WHERE edition_id=4 AND type="certificate"',
    );
    assert.strictEqual(row.length, 1);
    assert.strictEqual(row[0].type, 'certificate');
    assert.strictEqual(row[0].edition_id, 4);
    assert.strictEqual(row[0].rank, 1);
    assert.strictEqual(row[0].name, 'certificat-auth.pdf');
    assert.strictEqual(row[0].mime, 'application/pdf');
    assert.strictEqual(row[0].size_bytes, 98808);
    assert.strictEqual(row[0].specific_preview, 0);
  });

  it('Image with a specific preview', async () => {
    const src = path.join(config.asset.folder, 'red-tfm.png');
    const prv = path.join(config.asset.folder, 'blue-tfm.jpg');
    await assetSvc.setAsset(
      4,
      'specific-prv',
      fs.createReadStream(src),
      fs.createReadStream(prv),
    );
    const thumbnailFile = path.join(
      config.asset.folder,
      'img',
      'edition',
      '4-specific-prv.jpg',
    );
    const thumbnailHash = await hashfile(thumbnailFile);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      thumbnailHash,
      '8fc147fa3319a1fb53a3f4873d0fd419c6620a2709ded00b7a991da21f29d0b8',
    );
    const [row] = await sql.query(
      'SELECT * FROM asset WHERE edition_id=4 AND name="specific-prv.png"',
    );
    assert.strictEqual(row.length, 1);
    assert.strictEqual(row[0].edition_id, 4);
    assert.strictEqual(row[0].type, 'img');
    assert.strictEqual(row[0].name, 'specific-prv.png');
    assert.strictEqual(row[0].size_bytes, 225594);
    assert.strictEqual(row[0].rank, 0);
    assert.strictEqual(row[0].specific_preview, 1);
  });

  after(async () => {
    await sql.query('DELETE FROM asset WHERE edition_id = 4');
    await sql.query('DELETE FROM burn WHERE edition_id = 4');
    await sql.query('DELETE FROM edition WHERE id = 4');
    await exec(`rm ${config.asset.folder}/img/edition/4.*`);
    await exec(`rm ${config.asset.folder}/img/edition/4-*`);
    await exec(`rm ${config.asset.folder}/private/4/*`);
  });
});
