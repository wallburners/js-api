import { marked } from 'marked';

import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';
import ln from '../utils/LanguageNegotiator.js';

import artworkSvc from '../services/ArtworkService.js';

async function getWOAById(req, res) {
  const id = req.swagger.params.id.value;
  try {
    const workInfo = await artworkSvc.getArtworkById(id);
    workInfo.description = marked.parse(ln(req, workInfo.description));
    for (let i = 0; i < workInfo.editions.length; i++) {
      const edition = workInfo.editions[i];
      edition.techdetails = marked.parse(ln(req, edition.techdetails));
    }
    const collectorId = req.authInfo === undefined ? null : req.authInfo.id;
    workInfo.hideInvisibleCollectors(collectorId);
    res.send(workInfo);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
      return;
    }
    logger.error(err.stack);
    res.status(500).send([{ message: err.message }]);
  }
}

export default getWOAById;
