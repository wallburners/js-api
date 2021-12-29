import logger from '../utils/logger.js';

import artworkSvc from '../services/ArtworkService.js';

async function findWorkByTag(req, res) {
  try {
    const tag = req.swagger.params.tag.value;
    const artworkArray = await artworkSvc.getArtworkShortByTag(tag);
    const userId = req.authInfo === undefined ? null : req.authInfo.id;
    artworkArray.forEach((work) => {
      work.hideInvisibleCollectors(userId);
    });
    res.send({ moreavailable: false, works: artworkArray });
  } catch (err) {
    logger.error(err.stack);
    res.status(500).send([{ message: err.message }]);
  }
}

export default findWorkByTag;
