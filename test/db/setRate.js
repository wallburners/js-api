import assert from 'assert';
import fs from 'fs';
import path from 'path';

import sql from '../../utils/db.js';

import buySvc from '../../services/BuyService.js';

import config from '../../config.js';

import data from '../helpers/data.js';

const txHash = '0x2e74f44a612ec389c73ed663f63ffb781c846cd82d47a4b3906f8cd9deadbeef';
let invoice;
describe('setRate', () => {
  it('sets euro price for an existing burn purchase', async () => {
    await buySvc.recordETHPurchase(
      txHash,
      data.wbCId,
      data.banksyBurn,
      null,
      data.founderAccount,
      '10000000000000000', // 0.01 ETH
    );
    // Set transaction date to make sure rate does not change.
    await sql.query(
      `UPDATE burn_purchase SET transaction_date='2022-02-22'
       WHERE payment_scope='ethereum' AND transaction_hash=${txHash}`,
    );
    await buySvc.invoice('ethereum', txHash);
    const [rows] = await sql.query(
      `SELECT eur_cent_price, invoice_id, edition_id, rank
       FROM burn_purchase
       WHERE transaction_hash=${txHash} AND payment_scope='ethereum'`,
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].eur_cent_price, 2329);
    assert.strictEqual(rows[0].edition_id, data.banksyEdition);
    assert.strictEqual(rows[0].rank, data.banksyRank);
    invoice = path.join(
      config.asset.folder,
      'invoices',
      'wallburners.art',
      `${rows[0].invoice_id.toString().padStart(7, '0')}.pdf`,
    );
    const stats = fs.statSync(invoice);
    assert.strictEqual(Math.round(stats.size / 10 / 1024), 3);
  });

  after(async () => {
    await sql.query(
      `DELETE FROM burn_purchase
       WHERE transaction_hash=${txHash} AND payment_scope='ethereum'`,
    );
    fs.unlinkSync(invoice);
  });
});
