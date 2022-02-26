import assert from 'assert';

import sql from '../../utils/db.js';

import assetSvc from '../../services/AssetService.js';

import data from '../helpers/data.js';

const pubK = '0x0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000001';
describe('getExclusiveContent', () => {
  before(async () => {
    await sql.query(
      `UPDATE burn SET public_key=${pubK}, iv=0x01
       WHERE nft_id=${data.banksyBurn}`,
    );
    await sql.query(
      `UPDATE burn SET public_key=${pubK}, iv=0x01
       WHERE nft_id=0x0000000000000000000000000000000000000000000000000000000300000001`,
    );
  });

  it('gets exclusive content for edition 1', async () => {
    const excl = await assetSvc.getExclusiveContent(data.banksyBurn, pubK);
    assert.strictEqual(excl.exclusivecontents.length, 3);
    assert.strictEqual(excl.exclusivecontents[0].type, 'image');
    assert.strictEqual(excl.exclusivecontents[0].thumburl, undefined);
    assert.strictEqual(excl.exclusivecontents[0].mime, 'image/jpeg');
    assert.match(
      excl.exclusivecontents[0].url, /^http.*\/exclusive\/.*\/balloon.jpg/,
    );
    assert.strictEqual(excl.exclusivecontents[1].type, 'certificate');
    assert.strictEqual(excl.exclusivecontents[1].thumburl, undefined);
    assert.strictEqual(excl.exclusivecontents[1].mime, 'application/pdf');
    assert.strictEqual(excl.exclusivecontents[2].type, 'video');
    assert.match(
      excl.exclusivecontents[2].thumburl,
      /^http.*\/img\/edition\/1-shred-balloon.jpg/,
    );
    assert.match(
      excl.exclusivecontents[2].url,
      /^http.*\/exclusive\/.*\/shred-balloon.mp4/,
    );
    assert.strictEqual(excl.exclusivecontents[2].mime, 'video/mp4');
  });

  it('checks exclusive content order', async () => {
    const { exclusivecontents } = await assetSvc.getExclusiveContent(
      '0x0000000000000000000000000000000000000000000000000000000300000001',
      pubK,
    );
    assert.strictEqual(exclusivecontents.length, 3);
    assert.match(exclusivecontents[0].url, /ladyk-assise.jpg/);
    assert.match(exclusivecontents[1].url, /before-ladyk-arrow.jpg/);
    assert.match(exclusivecontents[2].url, /ladyk-arrow.jpg/);
  });

  after(async () => {
    await sql.query(
      `UPDATE burn SET public_key=NULL, iv=NULL WHERE public_key=${pubK}`,
    );
  });
});
