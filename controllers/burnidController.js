import logger from '../utils/logger.js';
import ln from '../utils/LanguageNegotiator.js';
import NotFoundError from '../utils/NotFoundError.js';
import TechnicalError from '../utils/TechnicalError.js';

import Burn from '../models/Burn.js';
import burnSvc from '../services/BurnService.js';

async function getBurnInfoById(req, res) {
  let editionId;
  let rank;
  try {
    try {
      ({ editionId, rank } = Burn.fromBurnId(req.swagger.params.id.value));
    } catch (err) {
      if (err instanceof TechnicalError) {
        logger.warn(err.stack);
        res.status(404).send([{ message: err.message }]);
        return;
      }
    }
    const burn = await burnSvc.getBurnInfo(editionId, rank);
    burn.description = ln(req, burn.description);
    for (let i = 0; i < burn.editions.length; i += 1) {
      burn.editions[i].techdetails = ln(req, burn.editions[i].techdetails);
    }
    const collectorId = req.authInfo === undefined ? null : req.authInfo.id;
    burn.hideInvisibleCollectors(collectorId);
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

export default getBurnInfoById;
