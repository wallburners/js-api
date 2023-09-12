import assert from 'assert';

import sql from '../../utils/db.js';
import mail from '../../utils/mail.js';

import signedCopySvc from '../../services/SignedCopyService.js';

import data from '../helpers/data.js';
import rowCount from '../helpers/rowCount.js';

const txHash = '0xe32df7d6c22cd31c7067f394c5646e89d385e9f9d4978e3dd9133eacea9a7cc7';
let wbContractAddr;

describe('Signed copy', () => {
  before(async () => {
    await sql.query(`DELETE FROM signed_copy WHERE tx_hash=${txHash}`);
    const [[{ contract_addr: addr }]] = await sql.query(
      'SELECT contract_addr FROM contract WHERE dns="wallburners.art"',
    );
    wbContractAddr = `0x${addr.toString('hex')}`;
  });

  it('Create signed copy', async () => {
    const scBefore = await rowCount('signed_copy');
    const params = {
      collectorid: data.founderId,
      address: {
        fullname: 'Antoine Bonavita',
        street1: '53 rue du test',
        street2: 'Appartement B',
        postalcode: '34000',
        city: 'MONTPELLIER CEDEX 12',
        country: 'FR',
      },
      height: 120,
      width: 160,
      comment: 'Cadre en alu, svp',
    };
    mail.forTesting.history = [];
    const scInfo = await signedCopySvc.createOrUpdateSignedCopy(
      txHash,
      wbContractAddr,
      data.banksyBurn,
      params,
    );
    assert.strictEqual(mail.forTesting.history.length, 2);
    const [mail0, mail1] = mail.forTesting.history;
    assert.strictEqual(mail0.from, 'dev-support@wallburners.art');
    assert.strictEqual(mail0.to, 'antoine@wallburners.art');
    assert.strictEqual(mail0.subject, 'Thank you for your order.');
    assert.strictEqual(mail1.from, 'dev-support@wallburners.art');
    assert.strictEqual(mail1.to, 'support@wallburners.art');
    assert.match(mail1.html, /Cadre en alu, svp/);
    const scAfter = await rowCount('signed_copy');
    assert.strictEqual(scAfter, scBefore + 1);
    const [rows] = await sql.query(
      `SELECT * FROM signed_copy WHERE tx_hash=${txHash}`,
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(`0x${rows[0].tx_hash.toString('hex')}`, txHash);
    assert.strictEqual(`0x${rows[0].nft_id.toString('hex')}`, data.banksyBurn);
    assert.strictEqual(rows[0].collector_id, data.founderId);
    assert.strictEqual(rows[0].full_name, params.address.fullname);
    assert.strictEqual(rows[0].street1, params.address.street1);
    assert.strictEqual(rows[0].street2, params.address.street2);
    assert.strictEqual(rows[0].postal_code, params.address.postalcode);
    assert.strictEqual(rows[0].city, params.address.city);
    assert.strictEqual(rows[0].country, params.address.country);
    assert.strictEqual(rows[0].height, params.height);
    assert.strictEqual(rows[0].width, params.width);
    assert.strictEqual(rows[0].order_comment, params.comment);
    assert.strictEqual(rows[0].processing_comment, null);
    assert.strictEqual(rows[0].status, 'accepted');
    assert.strictEqual(scInfo.txhash, txHash);
    assert.strictEqual(scInfo.burnid, data.banksyBurn);
    assert.strictEqual(scInfo.contractaddr, wbContractAddr);
    assert.deepStrictEqual(scInfo.address, params.address);
    assert.strictEqual(scInfo.height, params.height);
    assert.strictEqual(scInfo.width, params.width);
    assert.strictEqual(scInfo.comment, params.comment);
    assert.strictEqual(scInfo.message, undefined);
    assert.strictEqual(scInfo.status, 'accepted');
  });

  it('Updates allowed depending on status', async () => {
    let params = {
      address: { fullname: 'Alain Dupont' },
      comment: 'Please change size',
    };
    let scInfo = await signedCopySvc.createOrUpdateSignedCopy(
      txHash,
      undefined,
      undefined,
      params,
    );
    assert.strictEqual(scInfo.address.fullname, params.address.fullname);
    assert.strictEqual(scInfo.height, 120);
    assert.strictEqual(scInfo.comment, params.comment);
    params = { height: 666 };
    try {
      scInfo = await signedCopySvc.createOrUpdateSignedCopy(
        txHash,
        undefined,
        undefined,
        params,
      );
      assert.fail('Was able to change height on command');
    } catch (err) {
      assert.ok(
        err instanceof signedCopySvc.InvalidChangeForStatusError,
        'Refused to set height for the wrong reason',
      );
    }
    mail.forTesting.history = [];
    await signedCopySvc.startProduction(txHash);
    assert.strictEqual(mail.forTesting.history.length, 1);
    assert.strictEqual(
      mail.forTesting.history[0].from,
      'dev-support@wallburners.art',
    );
    assert.strictEqual(
      mail.forTesting.history[0].to,
      'antoine@wallburners.art',
    );
    assert.strictEqual(
      mail.forTesting.history[0].subject,
      'Your order is in preparation.',
    );
    params = { comment: 'A comment after production.' };
    try {
      scInfo = await signedCopySvc.createOrUpdateSignedCopy(
        txHash,
        undefined,
        undefined,
        params,
      );
      assert.fail('Was able to change comment on command in progress');
    } catch (err) {
      assert.ok(
        err instanceof signedCopySvc.InvalidChangeForStatusError,
        'Refused to set comment for the wrong reason',
      );
    }
    params = { address: { fullname: 'Gerard Oogle' } };
    scInfo = await signedCopySvc.createOrUpdateSignedCopy(
      txHash,
      undefined,
      undefined,
      params,
    );
    assert.strictEqual(scInfo.address.fullname, params.address.fullname);
    assert.strictEqual(scInfo.comment, 'Please change size');
    assert.strictEqual(scInfo.status, 'in-progress');
    mail.forTesting.history = [];
    await signedCopySvc.ship(txHash);
    assert.strictEqual(mail.forTesting.history.length, 1);
    const [mail0] = mail.forTesting.history;
    assert.strictEqual(mail0.from, 'dev-support@wallburners.art');
    assert.strictEqual(mail0.to, 'antoine@wallburners.art');
    assert.strictEqual(mail0.subject, 'Your order has been shipped.');
    params = { address: { fullname: 'Antoine Bonavita' } };
    try {
      scInfo = await signedCopySvc.createOrUpdateSignedCopy(
        txHash,
        undefined,
        undefined,
        params,
      );
      assert.fail('Was able to change address after shipping');
    } catch (err) {
      assert.ok(
        err instanceof signedCopySvc.InvalidChangeForStatusError,
        'Refused to change address for the wrong reason',
      );
    }
    scInfo = await signedCopySvc.getSignedCopyByTxHash(txHash);
    assert.strictEqual(scInfo.status, 'shipped');
    await signedCopySvc.delivered(txHash);
    try {
      scInfo = await signedCopySvc.createOrUpdateSignedCopy(
        txHash,
        undefined,
        undefined,
        params,
      );
      assert.fail('Was able to change address after shipping');
    } catch (err) {
      assert.ok(
        err instanceof signedCopySvc.InvalidChangeForStatusError,
        'Refused to change address for the wrong reason',
      );
    }
    scInfo = await signedCopySvc.getSignedCopyByTxHash(txHash);
    assert.strictEqual(scInfo.status, 'delivered');
    try {
      await signedCopySvc.reject(txHash);
      assert.fail('Was able to reject order already delivered');
    } catch (err) {
      assert.ok(
        err instanceof signedCopySvc.InvalidChangeForStatusError,
        'Refused to change status for the wrong reason',
      );
    }
    scInfo = await signedCopySvc.getSignedCopyByTxHash(txHash);
    assert.strictEqual(scInfo.status, 'delivered');
  });

  it('Can reject before shipping', async () => {
    const txHash2 = '0xefbbc22a2bbf86c74b84eb4b459530d3d3e5d53d7b4af98cd2230971c37db20c';
    await sql.query(`DELETE FROM signed_copy WHERE tx_hash=${txHash2}`);
    const params = {
      collectorid: data.founderId,
      address: {
        fullname: 'Gerard Oogle',
        street1: '12 rue du test',
        postalcode: '75008',
        city: 'PARIS, Texas',
        country: 'US',
      },
      height: 120,
      width: 160,
    };
    let scInfo = await signedCopySvc.createOrUpdateSignedCopy(
      txHash2,
      wbContractAddr,
      data.banksyBurn,
      params,
    );
    assert.strictEqual(scInfo.address.street2, undefined);
    assert.strictEqual(scInfo.comment, undefined);
    await signedCopySvc.reject(txHash2);
    scInfo = await signedCopySvc.getSignedCopyByTxHash(txHash2);
    assert.strictEqual(scInfo.status, 'rejected');
  });
});
