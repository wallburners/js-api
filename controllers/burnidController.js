import { marked } from 'marked';

import logger from '../utils/logger.js';
import ln from '../utils/LanguageNegotiator.js';
import NotFoundError from '../utils/NotFoundError.js';

import burnSvc from '../services/BurnService.js';

async function getBurnInfoById(req, res) {
  try {
    const burn = await burnSvc.getBurnInfoById(req.swagger.params.id.value);
    burn.description = marked.parse(ln(req, burn.description));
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
