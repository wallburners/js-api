import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import buySvc from '../services/BuyService.js';

async function purchaseToken(req, res) {
  if (req.authInfo && req.authInfo.id === undefined) {
    res.status(403).send([{ message: 'No user for this wallet' }]);
  } else {
    const edId = req.swagger.params.editionId.value;
    const rank = parseInt(req.swagger.params.rank.value, 10);
    try {
      const token = await buySvc.purchaseToken(
        edId,
        rank,
        req.authInfo.address,
        req.authInfo.id,
      );
      [token.tokenId] = token.params;
      res.send(token);
      return;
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
}

export default purchaseToken;
