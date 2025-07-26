import square from '../utils/square.js';
import logger from '../utils/logger.js';

import config from '../config.js';

import TechnicalError from '../utils/TechnicalError.js';

import buySvc from './BuyService.js';
import contractSvc from './ContractService.js';
import burnSvc from './BurnService.js';
import whitelistSvc from './WhitelistService.js';

async function redeemPurchaseToken(
  purchaseToken,
  euroCentPrice,
  sourceId,
  verificationToken,
  buyerId,
  dns,
) {
  const buying = buySvc.validateFiatPurchaseToken(
    purchaseToken,
    euroCentPrice,
  );
  const contract = await contractSvc.getContractByDns(dns);
  const payment = {
    locationId: contract.square.locationId,
    sourceId,
    amountMoney: {
      amount: euroCentPrice.toString(),
      currency: 'EUR',
    },
    verificationToken,
  };
  if (config.env === 'dev' && payment.sourceId === 'EXTERNAL') {
    payment.externalDetails = {
      source: `Test transaction - ${new Date()}`,
      type: 'OTHER',
    };
  }
  if (buying.editionId) {
    logger.info(
      `Buying burn ${buying.editionId}/${buying.rank} for ${euroCentPrice} EURcents`,
    );
    payment.idempotencyKey = [buyerId, buying.editionId, buying.rank,
      euroCentPrice, new Date().toISOString().substring(0, 10)].join('-');
  } else if (buying.nftId) {
    logger.info(
      `Buying unrevealed burn ${buying.nftId} for ${euroCentPrice} EURcents`,
    );
    payment.idempotencyKey = [buyerId, buying.workId, buying.workRank,
      euroCentPrice].join('-');
  } else {
    throw new TechnicalError(`Don't know what you are buying: ${buying}`);
  }
  let result;
  try {
    if (sourceId === undefined && euroCentPrice === 0) {
      logger.info('Buying at 0 euros: no call to Square.');
      result = { payment: { id: `freemint${payment.idempotencyKey}` } };
    } else {
      const sq = square.get(dns, contract.square);
      ({ result } = await sq.paymentsApi.createPayment(payment));
    }
  } catch (err) {
    logger.error(`Problem when creating payment ${JSON.stringify(payment)}: ${JSON.stringify(err)}`);
    throw err;
  }
  try {
    if (buying.editionId) {
      await burnSvc.setBurnFiatOwner(buying.editionId, buying.rank, buyerId);
      await buySvc.recordEURPurchase(
        result.payment.id,
        buying.editionId,
        buying.rank,
        buying.sellerId,
        buyerId,
        euroCentPrice,
      );
      await whitelistSvc.invalidateOnPurchase(
        buying.editionId,
        buyerId,
        buying.weiPrice,
      );
    } else {
      await burnSvc.setUnrevealedBurnFiatOwner(
        buying.workId,
        buying.workRank,
        buyerId,
      );
      await buySvc.recordUnrevealedEURPurchase(
        result.payment.id,
        buying.contractId,
        buying.nftId,
        buying.sellerId,
        buyerId,
        euroCentPrice,
      );
      await whitelistSvc.invalidateOnUnrevealedPurchase(
        buying.workId,
        buyerId,
        buying.weiPrice,
      );
    }
  } catch (err) {
    logger.error(`Problem when buying ${JSON.stringify(buying)} after payment: REFUND. Error was: ${err.stack}`);
    const refund = {
      idempotencyKey: `R${payment.idempotencyKey}`,
      amountMoney: payment.amountMoney,
      paymentId: result.payment.id,
      reason: 'Problem delivering',
    };
    const sq = square.get(dns, contract.square);
    const {
      result: res,
      statusCode: sc,
    } = await sq.refundsApi.refundPayment(refund);
    if (sc === 200) {
      logger.info(`Successful refund: ${JSON.stringify(res)}`);
    } else {
      logger.error(`Could not refund payment ${result.payment.id}!!!`);
    }
    throw err;
  }
}

export default {
  redeemPurchaseToken,
};
