import assert from 'assert';

import square from '../../utils/square.js';
import sql from '../../utils/db.js';

import squarePaymentSvc from '../../services/SquarePaymentService.js';
import buySvc from '../../services/BuyService.js';
import burnSvc from '../../services/BurnService.js';
import contractSvc from '../../services/ContractService.js';

import createBurn from '../helpers/createBurn.js';
import createBurnToReveal from '../helpers/createBurnToReveal.js';
import ensureWalletCollector from '../helpers/setupAccount.js';
import data from '../helpers/data.js';

const buyerId = await ensureWalletCollector();
const wbContract = await contractSvc.getContractById(data.wbCId);

describe('Purchase token to buy in EUR', () => {
  it('create and redeem purchase token for burn', async () => {
    const { editionId } = await createBurn();
    // .01 ETH
    await burnSvc.onSale(editionId, 1, '10000000000000000', null, null);
    const token = await buySvc.fiatPurchaseToken(
      editionId,
      1,
      null,
    );
    await squarePaymentSvc.redeemPurchaseToken(
      token.purchasetoken,
      token.eurocentprice,
      'EXTERNAL',
      undefined,
      buyerId,
      wbContract.dns,
    );
    let [rows] = await sql.query(
      'SELECT * FROM burn WHERE edition_id=? AND rank = 1',
      [editionId],
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].owner_id, buyerId);
    [rows] = await sql.query(
      'SELECT * FROM burn_purchase WHERE edition_id=? AND rank = 1',
      [editionId],
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].buyer_id, buyerId);
    assert.strictEqual(rows[0].eur_cent_price, token.eurocentprice);
  }).timeout(3000); // Invoice generation is slow.

  it('If setting owner fails, transaction is refunded', async () => {
    const sq = square.get(wbContract.dns, wbContract.square);
    const refundWas = sq.refundsApi.refundPayment;
    let refundCalls = 0;
    sq.refundsApi.refundPayment = (r) => {
      refundCalls += 1;
      refundWas(r);
    };
    const { editionId } = await createBurn();
    // .01 ETH
    await burnSvc.onSale(editionId, 1, '10000000000000000', null, null);
    const token = await buySvc.fiatPurchaseToken(
      editionId,
      1,
      null,
    );
    try {
      await squarePaymentSvc.redeemPurchaseToken(
        token.purchasetoken,
        token.eurocentprice,
        'EXTERNAL',
        undefined,
        404404, // Does not exist => will fail
        wbContract.dns,
      );
      assert.fail('Should not be able to redeem token.');
    } catch (err) {
      assert.strictEqual(refundCalls, 1);
      sq.refundsApi.refundPayment = refundWas;
    }
  });

  it('create and redeem purchase token for unrevealed burn', async () => {
    const { workId } = await createBurnToReveal();
    // .01 ETH
    const token = await buySvc.unrevealedFiatPurchaseToken(
      workId,
    );
    await squarePaymentSvc.redeemPurchaseToken(
      token.purchasetoken,
      token.eurocentprice,
      'EXTERNAL',
      undefined,
      buyerId,
      wbContract.dns,
    );
    let [rows] = await sql.query(
      'SELECT * FROM pending_burn WHERE artwork_id=? AND artwork_rank = 1',
      [workId],
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].owner_id, buyerId);
    [rows] = await sql.query(
      `SELECT * FROM burn_purchase
       WHERE nft_id=0x${rows[0].nft_id.toString('hex')}
       AND contract_id = ?`,
      [data.wbCId],
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].buyer_id, buyerId);
    assert.strictEqual(rows[0].eur_cent_price, token.eurocentprice);
  });
});
