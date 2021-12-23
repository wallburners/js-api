import assert from 'assert';

import burnSvc from '../../services/BurnService.js';
import sql from '../../utils/db.js';

import data from '../helpers/data.js';

let ownerId;
describe('BurnService - visibility', () => {
  before(async () => {
    const [rows] = await sql.query(
      `SELECT owner_id FROM burn WHERE nft_id=${data.banksyBurn}`,
    );
    assert.strictEqual(rows.length, 1);
    ownerId = rows[0].owner_id;
  });

  it('change visibility back and forth', async () => {
    let visible = await burnSvc.setVisibility(data.banksyBurn, ownerId, false);
    assert.strictEqual(visible, false);
    const [rows] = await sql.query(
      `SELECT visible FROM burn WHERE nft_id=${data.banksyBurn}`,
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].visible, 0);
    visible = await burnSvc.setVisibility(data.banksyBurn, ownerId, true);
    assert.strictEqual(visible, true);
  });

  it('sets visibility twice', async () => {
    let visible = await burnSvc.setVisibility(data.banksyBurn, ownerId, false);
    assert.strictEqual(visible, false);
    visible = await burnSvc.setVisibility(data.banksyBurn, ownerId, false);
    assert.strictEqual(visible, false);
    const [rows] = await sql.query(
      `SELECT visible FROM burn WHERE nft_id=${data.banksyBurn}`,
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].visible, 0);
  });

  after(async () => {
    await sql.query(
      `UPDATE burn SET visible=1 WHERE nft_id=${data.banksyBurn}`,
    );
  });
});
