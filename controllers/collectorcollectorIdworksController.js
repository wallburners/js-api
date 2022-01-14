import logger from '../utils/logger.js';

import artworkSvc from '../services/ArtworkService.js';

async function findWorkByCollector(req, res) {
  try {
    const id = req.swagger.params.collectorId.value;
    const artworkArray = await artworkSvc.getArtworkShortByCollector(id);
    const userId = req.authInfo === undefined ? null : req.authInfo.id;
    //  If owner does not want to be seen, we should hide the artworks when
    // listing his/her artworks, except if it's him/her asking for it
    const visibleArtworks = artworkArray.filter(
      (work) => work.showOwnerCount > 0 || id === userId,
    );
    artworkArray.forEach((work) => {
      work.hideInvisibleCollectors(userId);
    });
    res.send({ moreavailable: false, works: visibleArtworks });
  } catch (err) {
    logger.error(err.stack);
    res.status(500).send([{ message: err.message }]);
  }
}

export default findWorkByCollector;
