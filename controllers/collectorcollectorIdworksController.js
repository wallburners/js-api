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
    res.send(artworkArray.filter(
      (work) => work.visibleCount > 0 || id === userId,
    ));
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
