import assert from 'assert';
import fs from 'fs';
import path from 'path';

import sql from '../../utils/db.js';

import buySvc from '../../services/BuyService.js';

import config from '../../config.js';

import data from '../helpers/data.js';

const paymentId = 'bP9mAsEMYPUGjjGNaNO5ZDVyLhSZY';
const txHex = Buffer.from(paymentId, 'ascii').toString('hex').padStart(64, '0');
let invoice;
describe('Purchase in EUR', () => {
  it('create burn purchase for EUR with wallet (unlikely)', async () => {
    await buySvc.recordEURPurchase(
      paymentId,
      1,
      data.banksyBurn,
      null,
      data.founderAccount,
      '10000', // 10 EUR
    );
    const [rows] = await sql.query(
      `SELECT eur_cent_price, price, currency, currency_multiplier, invoice_id
       FROM burn_purchase
       WHERE transaction_hash=0x${txHex}
       AND payment_scope='square'`,
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].eur_cent_price, 10000);
    assert.strictEqual(rows[0].price, '10000');
    assert.strictEqual(rows[0].currency, 'EUR');
    assert.strictEqual(rows[0].currency_multiplier, 2);
    invoice = path.join(
      config.asset.folder,
      'invoices',
      `${rows[0].invoice_id.toString().padStart(7, '0')}.pdf`,
    );
    const stats = fs.statSync(invoice);
    assert.strictEqual(Math.round(stats.size / 1024), 24);
  });

  after(async () => {
    await sql.query(
      `DELETE FROM burn_purchase
       WHERE transaction_hash=0x${txHex}
       AND payment_scope='square'`,
    );
    fs.unlinkSync(invoice);
  });
});
