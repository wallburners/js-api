import square from '../utils/square.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import buySvc from '../services/BuyService.js';
import contractSvc from '../services/ContractService.js';
import squarePaymentSvc from '../services/SquarePaymentService.js';

async function purchaseTokenSquare(req, res) {
  const edId = req.swagger.params.editionId.value;
  const rank = parseInt(req.swagger.params.rank.value, 10);
  try {
    const token = await buySvc.fiatPurchaseToken(
      edId,
      rank,
      req.authInfo.id,
    );
    const contract = await contractSvc.getContractByDns(req.partnerDNS);
    token.locationid = contract.square.locationId;
    token.applicationid = contract.square.applicationId;
    res.send(token);
  } catch (err) {
    if (err instanceof NotFoundError) {
      logger.warn(err.stack);
      res.status(404).send([{ message: err.message }]);
    } else if (err instanceof buySvc.NotForSaleError) {
      logger.warn(err.stack);
      const nfsErr = { message: err.message };
      if (err.max) {
        nfsErr.max = err.max;
        nfsErr.maxtype = err.maxtype;
      }
      res.status(409).send([nfsErr]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

async function purchaseTokenSquareUnrevealed(req, res) {
  const workId = req.swagger.params.workId.value;
  try {
    const token = await buySvc.unrevealedFiatPurchaseToken(
      workId,
      req.authInfo.id,
    );
    const contract = await contractSvc.getContractByDns(req.partnerDNS);
    token.locationid = contract.square.locationId;
    token.applicationid = contract.square.applicationId;
    res.send(token);
  } catch (err) {
    if (err instanceof NotFoundError) {
      logger.warn(err.stack);
      res.status(404).send([{ message: err.message }]);
    } else if (err instanceof buySvc.NotForSaleError) {
      logger.warn(err.stack);
      const nfsErr = { message: err.message };
      if (err.max) {
        nfsErr.max = err.max;
        nfsErr.maxtype = err.maxtype;
      }
      res.status(409).send([nfsErr]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

async function squarePayment(req, res) {
  const body = req.swagger.params.body.value;
  try {
    await squarePaymentSvc.redeemPurchaseToken(
      body.purchasetoken,
      body.eurocentprice,
      body.sourceid,
      body.verificationtoken,
      req.authInfo.id,
      req.partnerDNS,
    );
    res.status(200).send();
  } catch (err) {
    if (err instanceof square.ApiError) {
      logger.warn(err.stack);
      res.status(400).send([{ message: JSON.stringify(err.errors) }]);
    } else if (err instanceof buySvc.NotForSaleError) {
      logger.warn(err.stack);
      res.status(409).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export {
  purchaseTokenSquare,
  purchaseTokenSquareUnrevealed,
  squarePayment,
};
