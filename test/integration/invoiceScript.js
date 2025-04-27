import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';

import sql from '../../utils/db.js';

import buySvc from '../../services/BuyService.js';

import config from '../../config.js';

import data from '../helpers/data.js';

let invoice;
describe('ETH purchase invoices', () => {
  const txHash = '0x2e74f44a612ec389c73ed663f63ffb781c846cd82d47a4b3906f8cd9beefdead';
  it('runs script to create invoice for a burn purchase', async () => {
    await buySvc.recordETHPurchase(
      txHash,
      data.wbCId,
      data.banksyBurn,
      null,
      data.founderAccount,
      '100000000000000000', // 0.1 ETH
    );
    await sql.query(
      `UPDATE burn_purchase SET transaction_date=?
       WHERE transaction_hash=${txHash} AND payment_scope='ethereum'`,
      [new Date('2022-03-22 17:14')],
    );
    spawnSync(
      'node',
      ['scripts/genInvoice.js', `ethereum/${txHash.slice(2)}`],
      { stdio: 'inherit' },
    );
    const [rows] = await sql.query(
      `SELECT eur_cent_price, invoice_id, edition_id, rank
       FROM burn_purchase
       WHERE transaction_hash=${txHash} AND payment_scope='ethereum'`,
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].eur_cent_price, 26937);
    invoice = path.join(
      config.asset.folder,
      'invoices',
      'wallburners.art',
      `${rows[0].invoice_id.toString().padStart(7, '0')}.pdf`,
    );
    const stats = fs.statSync(invoice);
    assert.strictEqual(Math.round(stats.size / 1024), 33);
    fs.unlinkSync(invoice);
    spawnSync(
      'node',
      ['scripts/genInvoice.js', `ethereum/${txHash.slice(2)}`],
      { stdio: 'inherit' },
    );
    const newStats = fs.statSync(invoice);
    assert.strictEqual(newStats.size, stats.size);
  }).timeout(10000);

  after(async () => {
    await sql.query(
      `DELETE FROM burn_purchase
       WHERE transaction_hash=${txHash} AND payment_scope='ethereum'`,
    );
    if (invoice) {
      fs.unlinkSync(invoice);
    }
  });
});

describe('EUR purchase invoices', () => {
  const paymentId = 'TbNQ1ZqsiSqtsueQEcyyh2dTWDUZY';
  const txHash = `0x${Buffer.from(paymentId, 'ascii').toString('hex').padStart(64, '0')}`;

  it('runs script to regenerate invoice for a fiat purchase', async () => {
    await buySvc.recordEURPurchase(
      paymentId,
      data.banksyEdition,
      data.banksyRank,
      null,
      data.founderId,
      '100000', // 1000 EUR
    );
    spawnSync(
      'node',
      ['scripts/genInvoice.js', 'new'],
      { stdio: 'inherit' },
    );
    const [rows] = await sql.query(
      `SELECT invoice_id, eur_cent_price
       FROM burn_purchase
       WHERE transaction_hash=${txHash} AND payment_scope='square'`,
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].eur_cent_price, 100000);
    invoice = path.join(
      config.asset.folder,
      'invoices',
      'wallburners.art',
      `${rows[0].invoice_id.toString().padStart(7, '0')}.pdf`,
    );
    const stats = fs.statSync(invoice);
    assert.strictEqual(Math.round(stats.size / 10 / 1024), 3);
    fs.unlinkSync(invoice);
    spawnSync(
      'node',
      ['scripts/genInvoice.js', `square/${txHash.slice(2)}`],
      { stdio: 'inherit' },
    );
    const newStats = fs.statSync(invoice);
    assert.strictEqual(newStats.size, stats.size);
  }).timeout(10000);

  after(async () => {
    await sql.query(
      `DELETE FROM burn_purchase
       WHERE transaction_hash=${txHash} AND payment_scope='square'`,
    );
    if (invoice) {
      fs.unlinkSync(invoice);
    }
  });
});

describe('No invoice on secondary purchases or gifts', () => {
  const txHash = '0xb0AabeA1012ec389c73ed663f63ffb781c846cd82d47a4b3906f8cd9beefdead';
  it('Run script', async () => {
    await buySvc.recordETHPurchase(
      txHash,
      data.wbCId,
      data.banksyBurn,
      null,
      data.founderAccount,
      '100000000000000000', // 0.1 ETH
    );
    await sql.query(
      `UPDATE burn_purchase
       SET transaction_date=?, seller_id=?
       WHERE transaction_hash=${txHash} AND payment_scope='ethereum'`,
      [new Date('2022-09-22 17:14'), data.founderId],
    );
    spawnSync(
      'node',
      ['scripts/genInvoice.js', 'new'],
      { stdio: 'inherit' },
    );
    let [rows] = await sql.query(
      `SELECT eur_cent_price, invoice_id, edition_id, rank
       FROM burn_purchase
       WHERE transaction_hash=${txHash} AND payment_scope='ethereum'`,
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].invoice_id, null);
    await sql.query(
      `UPDATE burn_purchase
       SET price=0, seller_id=null
       WHERE transaction_hash=${txHash} AND payment_scope='ethereum'`,
    );
    spawnSync(
      'node',
      ['scripts/genInvoice.js', `ethereum/${txHash.slice(2)}`],
      { stdio: 'inherit' },
    );
    [rows] = await sql.query(
      `SELECT eur_cent_price, invoice_id, edition_id, rank
       FROM burn_purchase
       WHERE transaction_hash=${txHash} AND payment_scope='ethereum'`,
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].invoice_id, null);
  }).timeout(6000);

  after(async () => {
    await sql.query(
      `DELETE FROM burn_purchase
       WHERE transaction_hash=${txHash} AND payment_scope='ethereum'`,
    );
  });
});
