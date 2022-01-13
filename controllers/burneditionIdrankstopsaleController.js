import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import burnSvc from '../services/BurnService.js';

async function stopSale(req, res) {
  const editionId = req.swagger.params.editionId.value;
  const rank = parseInt(req.swagger.params.rank.value, 10);
  const userId = req.authInfo.id;
  try {
    await burnSvc.stopSale(editionId, rank, userId);
    res.status(200).send();
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else if (err instanceof burnSvc.NotOwnerError) {
      res.status(403).send([{ message: 'Only owner can put on sale' }]);
    } else if (err instanceof burnSvc.NotOnSale) {
      // Stopping sale of somethign not on sale is fine...
      res.status(200).send();
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default stopSale;
