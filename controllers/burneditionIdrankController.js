import logger from '../utils/logger.js';
import present from '../utils/present.js';
import NotFoundError from '../utils/NotFoundError.js';
import LN from '../utils/LanguageNegotiator.js';

import burnSvc from '../services/BurnService.js';

async function getBurnInfo(req, res) {
  const edId = req.swagger.params.editionId.value;
  const rank = parseInt(req.swagger.params.rank.value, 10);
  try {
    const collectorId = req.authInfo === undefined ? null : req.authInfo.id;
    const burn = await burnSvc.getBurnInfo(edId, rank, collectorId);
    present(burn, req);
    for (let i = 0; i < burn.editions.length; i += 1) {
      present(burn.editions[i], req);
    }
    burn.hideInvisibleCollectors(collectorId, new LN(req));
    res.send(burn);
  } catch (err) {
    if (err instanceof NotFoundError) {
      logger.warn(err.stack);
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.warn(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default getBurnInfo;
