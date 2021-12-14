import logger from '../utils/logger.js';

import NotFoundError from '../utils/NotFoundError.js';

import artworkSvc from '../services/ArtworkService.js';

async function findWorkByCollector(req, res) {
  try {
    const id = req.swagger.params.collectorId.value;
    const artworkArray = await artworkSvc.getArtworkShortByCollector(id);
    res.send(artworkArray);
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
