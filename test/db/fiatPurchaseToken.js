import assert from 'assert';

import buySvc from '../../services/BuyService.js';
import burnSvc from '../../services/BurnService.js';

import createBurn from '../helpers/createBurn.js';
import createBurnToReveal from '../helpers/createBurnToReveal.js';
import data from '../helpers/data.js';

describe('Purchase token to buy in EUR', () => {
  it('create and check purchase token for burn', async () => {
    const { editionId } = await createBurn();
    // .01 ETH
    await burnSvc.onSale(editionId, 1, '10000000000000000', null, null);
    const token = await buySvc.fiatPurchaseToken(
      editionId,
      1,
      null,
    );
    const buying = buySvc.validateFiatPurchaseToken(
      token.purchasetoken,
      token.eurocentprice,
    );
    assert.strictEqual(buying.editionId, editionId);
    assert.strictEqual(buying.rank, 1);
    assert.strictEqual(buying.sellerId, null);
    assert.strictEqual(buying.workId, undefined);
    assert.strictEqual(buying.workRank, undefined);
  });

  it('tampering with price invalidates token', async () => {
    const { editionId } = await createBurn();
    // .01 ETH
    await burnSvc.onSale(editionId, 1, '10000000000000000', null, null);
    const token = await buySvc.fiatPurchaseToken(
      editionId,
      1,
      null,
    );
    try {
      buySvc.validateFiatPurchaseToken(
        token.purchasetoken,
        token.eurocentprice - 1,
      );
      assert.fail('Tampering with price invalidates token');
    } catch (err) {
      assert.ok(
        err instanceof buySvc.InvalidTokenError,
        'Must throw InvalidTokenError',
      );
    }
  });

  it('create and validate purchase token for unrevealed burn', async () => {
    const { workId, nftIds: [nftId] } = await createBurnToReveal();
    // .01 ETH
    const token = await buySvc.unrevealedFiatPurchaseToken(
      workId,
      null,
    );
    const buying = buySvc.validateFiatPurchaseToken(
      token.purchasetoken,
      token.eurocentprice,
    );
    assert.strictEqual(buying.workId, workId);
    assert.strictEqual(buying.workRank, 1);
    assert.strictEqual(buying.nftId, nftId);
    assert.strictEqual(buying.contractId, data.wbCId);
    assert.strictEqual(buying.sellerId, null);
    assert.strictEqual(buying.rank, undefined);
    assert.strictEqual(buying.editionId, undefined);
  });
});
