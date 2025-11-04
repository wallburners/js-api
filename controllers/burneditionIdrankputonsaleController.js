import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import burnSvc from '../services/BurnService.js';

async function putOnSale(req, res) {
  const edId = req.swagger.params.editionId.value;
  const rank = parseInt(req.swagger.params.rank.value, 10);
  const { price } = req.swagger.params.body.value;
  const userId = req.authInfo.id;
  try {
    const dualPrice = await burnSvc.onSale(edId, rank, price, null, userId);
    res.send({ price: dualPrice.wei });
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else if (err instanceof burnSvc.NotOwnerError) {
      res.status(403).send([{ message: 'Only owner can put on sale' }]);
    } else if (err instanceof burnSvc.NoNFTError) {
      res.status(409).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default putOnSale;
