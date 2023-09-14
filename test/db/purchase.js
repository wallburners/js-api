import assert from 'assert';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

import sql from '../../utils/db.js';
import mail from '../../utils/mail.js';

import Burn from '../../models/Burn.js';

import buySvc from '../../services/BuyService.js';
import revealSvc from '../../services/RevealService.js';

import config from '../../config.js';

import createBurnToReveal from '../helpers/createBurnToReveal.js';
import createBurn from '../helpers/createBurn.js';
import ensureWalletCollector from '../helpers/setupAccount.js';
import data from '../helpers/data.js';

const ownerAccount = `0x${crypto.randomBytes(20).toString('hex')}`;
const ownerId = await ensureWalletCollector(ownerAccount);

describe('Purchase in EUR', () => {
  const paymentId = 'bP9mAsEMYPUGjjGNaNO5ZDVyLhSZY';
  const txHex = Buffer.from(paymentId, 'ascii').toString('hex')
    .padStart(64, '0');
  let invoice;

  it('create burn purchase for EUR', async () => {
    await buySvc.recordEURPurchase(
      paymentId,
      data.banksyEdition,
      data.banksyRank,
      null,
      ownerId,
      '10000', // 10 EUR
    );
    let [rows] = await sql.query(
      `SELECT eur_cent_price, price, currency, currency_multiplier, invoice_id,
              edition_id, rank, contract_id, nft_id
       FROM burn_purchase
       WHERE transaction_hash=0x${txHex}
       AND payment_scope='square'`,
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].eur_cent_price, 10000);
    assert.strictEqual(rows[0].price, '10000');
    assert.strictEqual(rows[0].currency, 'EUR');
    assert.strictEqual(rows[0].currency_multiplier, 2);
    assert.strictEqual(rows[0].edition_id, data.banksyEdition);
    assert.strictEqual(rows[0].rank, data.banksyRank);
    assert.strictEqual(rows[0].contract_id, data.wbCId);
    assert.strictEqual(`0x${rows[0].nft_id.toString('hex')}`, data.banksyBurn);
    assert.strictEqual(rows[0].invoice_id, null);
    await buySvc.invoice('square', `0x${txHex}`);
    [rows] = await sql.query(
      `SELECT invoice_id
       FROM burn_purchase
       WHERE transaction_hash=0x${txHex}
       AND payment_scope='square'`,
    );
    invoice = path.join(
      config.asset.folder,
      'invoices',
      'wallburners.art',
      `${rows[0].invoice_id.toString().padStart(7, '0')}.pdf`,
    );
    const stats = fs.statSync(invoice);
    assert.strictEqual(Math.round(stats.size / 1024), 34);
  });

  it('unrevealed burn purchase for EUR', async () => {
    const payId = Date.now().toString();
    const txH = Buffer.from(payId, 'ascii').toString('hex').padStart(64, '0');
    const { workId, editionId, nftIds: [nftId] } = await createBurnToReveal();
    await buySvc.recordUnrevealedEURPurchase(
      payId,
      data.wbCId,
      nftId,
      null,
      ownerId,
      '10000', // 10 EUR
    );
    let [rows] = await sql.query(
      `SELECT eur_cent_price, price, currency, currency_multiplier, invoice_id,
              edition_id, rank, contract_id, nft_id
       FROM burn_purchase
       WHERE transaction_hash=0x${txH}
       AND payment_scope='square'`,
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].eur_cent_price, 10000);
    assert.strictEqual(rows[0].price, '10000');
    assert.strictEqual(rows[0].currency, 'EUR');
    assert.strictEqual(rows[0].currency_multiplier, 2);
    assert.strictEqual(rows[0].edition_id, null);
    assert.strictEqual(rows[0].rank, null);
    assert.strictEqual(rows[0].invoice_id, null);
    assert.strictEqual(rows[0].contract_id, data.wbCId);
    assert.strictEqual(`0x${rows[0].nft_id.toString('hex')}`, nftId);
    await sql.query(
      `UPDATE pending_burn SET owner_id=?, owner_eth_addr=NULL
       WHERE artwork_id=?`,
      [ownerId, workId],
    );
    await revealSvc.forTesting.revealBurn(
      data.wbCId,
      nftId,
      editionId,
      1,
    );
    [rows] = await sql.query(
      `SELECT eur_cent_price, price, currency, currency_multiplier, invoice_id,
              edition_id, rank, contract_id, nft_id
       FROM burn_purchase
       WHERE transaction_hash=0x${txH}
       AND payment_scope='square'`,
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].edition_id.toString(), editionId);
    assert.strictEqual(rows[0].rank, 1);
    assert.strictEqual(rows[0].invoice_id, null);
    assert.strictEqual(rows[0].nft_id, null);
    await buySvc.invoice('square', `0x${txH}`);
    [rows] = await sql.query(
      `SELECT invoice_id
       FROM burn_purchase
       WHERE transaction_hash=0x${txH}
       AND payment_scope='square'`,
    );
    invoice = path.join(
      config.asset.folder,
      'invoices',
      'wallburners.art',
      `${rows[0].invoice_id.toString().padStart(7, '0')}.pdf`,
    );
    const stats = fs.statSync(invoice);
    assert.strictEqual(Math.round(stats.size / 1024), 34);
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

describe('Purchase in ETH', () => {
  it('unrevealed burn purchase', async () => {
    const payId = Date.now().toString();
    const txH = Buffer.from(payId, 'ascii').toString('hex').padStart(64, '1');
    const { nftIds: [nftId] } = await createBurnToReveal();
    await buySvc.recordETHPurchase(
      `0x${txH}`,
      data.wbCId,
      nftId,
      null,
      ownerAccount,
      '1100000000000000000', // 1.1 ETH
    );
    const [rows] = await sql.query(
      `SELECT eur_cent_price, price, currency, currency_multiplier, invoice_id,
              edition_id, rank, contract_id, nft_id
       FROM burn_purchase
       WHERE transaction_hash=0x${txH}
       AND payment_scope='ethereum'`,
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].eur_cent_price, null);
    assert.strictEqual(rows[0].price, '1100000000000000000');
    assert.strictEqual(rows[0].currency, 'ETH');
    assert.strictEqual(rows[0].currency_multiplier, 18);
    assert.strictEqual(rows[0].edition_id, null);
    assert.strictEqual(rows[0].rank, null);
    assert.strictEqual(rows[0].invoice_id, null);
    assert.strictEqual(rows[0].contract_id, data.wbCId);
    assert.strictEqual(`0x${rows[0].nft_id.toString('hex')}`, nftId);
  });
});

describe('Purchase emails', () => {
  const paymentId = '2P9mAsEMYPUGjjGNaNO5ZDVyLhSZY';
  const txHex = Buffer.from(paymentId, 'ascii').toString('hex')
    .padStart(64, '0');

  it('EUR purchase - one email', async () => {
    mail.forTesting.history = [];
    await buySvc.recordEURPurchase(
      paymentId,
      data.banksyEdition,
      data.banksyRank,
      null,
      ownerId,
      '10000', // 10 EUR
    );
    assert.strictEqual(mail.forTesting.history.length, 1);
    const [mail0] = mail.forTesting.history;
    assert.strictEqual(mail0.from, 'dev-support@wallburners.art');
    assert.strictEqual(mail0.to, `${ownerAccount}@wallburners.art`);
    assert.strictEqual(mail0.subject, 'Thank you for your purchase.');
  });

  it('ETH purchase - one email', async () => {
    const payId = Date.now().toString();
    const txH = Buffer.from(payId, 'ascii').toString('hex').padStart(64, '1');
    const { editionId } = await createBurn();
    const nftId = Burn.toBurnId(editionId, 1);
    mail.forTesting.history = [];
    await sql.query(
      `UPDATE burn SET nft_id=${nftId}, contract_id=?
       WHERE edition_id=? AND rank=1`,
      [data.wbCId, editionId],
    );
    await buySvc.recordETHPurchase(
      `0x${txH}`,
      data.wbCId,
      nftId,
      null,
      ownerAccount,
      '1100000000000000000', // 1.1 ETH
    );
    assert.strictEqual(mail.forTesting.history.length, 1);
    const [mail0] = mail.forTesting.history;
    assert.strictEqual(mail0.from, 'dev-support@wallburners.art');
    assert.strictEqual(mail0.to, `${ownerAccount}@wallburners.art`);
    assert.strictEqual(mail0.subject, 'Thank you for your purchase.');
    await buySvc.recordETHPurchase(
      `0x${txH}`,
      data.wbCId,
      nftId,
      null,
      ownerAccount,
      '1100000000000000000', // 1.1 ETH
    );
    assert.strictEqual(mail.forTesting.history.length, 1);
  });

  after(async () => {
    await sql.query(
      `DELETE FROM burn_purchase
       WHERE transaction_hash=0x${txHex}
       AND payment_scope='square'`,
    );
  });
});
