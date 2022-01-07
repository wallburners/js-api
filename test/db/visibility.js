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
    let showOwner = await burnSvc.setShowOwner(data.banksyBurn, ownerId, false);
    assert.strictEqual(showOwner, false);
    const [rows] = await sql.query(
      `SELECT show_owner FROM burn WHERE nft_id=${data.banksyBurn}`,
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].show_owner, 0);
    showOwner = await burnSvc.setShowOwner(data.banksyBurn, ownerId, true);
    assert.strictEqual(showOwner, true);
  });

  it('sets visibility twice', async () => {
    let showOwner = await burnSvc.setShowOwner(data.banksyBurn, ownerId, false);
    assert.strictEqual(showOwner, false);
    showOwner = await burnSvc.setShowOwner(data.banksyBurn, ownerId, false);
    assert.strictEqual(showOwner, false);
    const [rows] = await sql.query(
      `SELECT show_owner FROM burn WHERE nft_id=${data.banksyBurn}`,
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].show_owner, 0);
  });

  after(async () => {
    await sql.query(
      `UPDATE burn SET show_owner=1 WHERE nft_id=${data.banksyBurn}`,
    );
  });
});
