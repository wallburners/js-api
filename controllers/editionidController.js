import { marked } from 'marked';

import logger from '../utils/logger.js';
import ln from '../utils/LanguageNegotiator.js';
import NotFoundError from '../utils/NotFoundError.js';

import editionSvc from '../services/EditionService.js';

async function getEditionInfo(req, res) {
  const edId = req.swagger.params.id.value;
  try {
    const work = await editionSvc.getEditionInfo(edId);
    work.description = marked.parse(ln(req, work.description));
    work.editions[0].techdetails = ln(req, work.editions[0].techdetails);
    const collectorId = req.authInfo === undefined ? null : req.authInfo.id;
    work.hideInvisibleCollectors(collectorId);
    res.send(work);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default getEditionInfo;
