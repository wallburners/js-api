import NotFoundError from '../utils/NotFoundError.js';
import ln from '../utils/LanguageNegotiator.js';

import artworkSvc from '../services/ArtworkService.js';

async function getWOAById(req, res) {
  const id = req.swagger.params.id.value;
  try {
    const workInfo = await artworkSvc.getArtworkById(id);
    workInfo.description = ln(req, workInfo.description);
    for (let i = 0; i < workInfo.editions.length; i++) {
      const edition = workInfo.editions[i];
      edition.techdetails = ln(req, edition.techdetails);
    }
    const collectorId = req.authInfo === undefined ? null : req.authInfo.id;
    workInfo.hideInvisibleCollectors(collectorId);
    res.send(workInfo);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(400).send({ message: err.message });
      return;
    }
    throw err;
  }
}

export default getWOAById;
