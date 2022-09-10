import logger from '../utils/logger.js';
import LN from '../utils/LanguageNegotiator.js';

import artworkSvc from '../services/ArtworkService.js';

async function findWorkByCollector(req, res) {
  try {
    const id = req.swagger.params.collectorId.value;
    const userId = req.authInfo?.id;
    const workArray = await artworkSvc.getArtworkShortByCollector(id, userId);
    //  If owner does not want to be seen, we should hide the artworks when
    // listing his/her artworks, except if it's him/her asking for it
    const visibleArtworks = workArray.filter(
      (work) => work.showOwnerCount > 0 || id === userId,
    );
    const ln = new LN(req);
    workArray.forEach((work) => {
      work.hideInvisibleCollectors(userId, ln);
      work.present(ln);
    });
    res.send({ moreavailable: false, works: visibleArtworks });
  } catch (err) {
    logger.error(err.stack);
    res.status(500).send([{ message: err.message }]);
  }
}

export default findWorkByCollector;
