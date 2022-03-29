import logger from '../utils/logger.js';
import LN from '../utils/LanguageNegotiator.js';

import artworkSvc from '../services/ArtworkService.js';

async function findWorkByCurator(req, res) {
  try {
    const id = req.swagger.params.curatorId.value;
    const artworkArray = await artworkSvc.getArtworkShortByCurator(id);
    const userId = req.authInfo === undefined ? null : req.authInfo.id;
    const ln = new LN(req);
    artworkArray.forEach((work) => {
      work.hideInvisibleCollectors(userId, ln);
    });
    res.send({ moreavailable: false, works: artworkArray });
  } catch (err) {
    logger.error(err.stack);
    res.status(500).send([{ message: err.message }]);
  }
}

export default findWorkByCurator;
