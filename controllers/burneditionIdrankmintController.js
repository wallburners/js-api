import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import buySvc from '../services/BuyService.js';

async function mint(req, res) {
  const edId = req.swagger.params.editionId.value;
  const rank = parseInt(req.swagger.params.rank.value, 10);
  try {
    const token = await buySvc.mintOwned(edId, rank, req.authInfo.id);
    res.send(token);
  } catch (err) {
    if (err instanceof NotFoundError) {
      logger.warn(err.stack);
      res.status(404).send([{ message: err.message }]);
    } else if (err instanceof buySvc.NotOwnerError) {
      logger.warn(err.message);
      res.status(403).send([{ message: err.message }]);
    } else if (
      err instanceof buySvc.AlreadyMintedError
      || err instanceof buySvc.NoWalletError
    ) {
      logger.warn(err.message);
      res.status(409).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default mint;
