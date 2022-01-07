import logger from '../utils/logger.js';

import NotFoundError from '../utils/NotFoundError.js';

import artworkSvc from '../services/ArtworkService.js';

async function findWorkByCollector(req, res) {
  try {
    const id = req.swagger.params.collectorId.value;
    const artworkArray = await artworkSvc.getArtworkShortByCollector(id);
    const userId = req.authInfo === undefined ? null : req.authInfo.id;
    artworkArray.forEach((work) => {
      work.hideInvisibleCollectors(userId);
    });
    //  If owner does not want to be seen, we should hide the artworks when
    // listing his/her artworks, except if it's him/her asking for it
    const visibleArtworks = artworkArray.filter(
      (work) => work.showOwnerCount > 0 || id === userId,
    );
    res.send({ moreavailable: false, works: visibleArtworks });
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default findWorkByCollector;
