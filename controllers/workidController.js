import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';
import present from '../utils/present.js';
import LN from '../utils/LanguageNegotiator.js';

import artworkSvc from '../services/ArtworkService.js';

async function getWorkById(req, res) {
  const id = req.swagger.params.id.value;
  try {
    const collectorId = req.authInfo === undefined ? null : req.authInfo.id;
    const workInfo = await artworkSvc.getArtworkById(
      id,
      collectorId,
      req.authInfo?.address,
    );
    present(workInfo, req);
    for (let i = 0; i < workInfo.editions.length; i++) {
      present(workInfo.editions[i], req);
    }
    workInfo.hideInvisibleCollectors(collectorId, new LN(req));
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

async function getWorkByEditionId(req, res) {
  const id = req.swagger.params.id.value;
  try {
    const collectorId = req.authInfo === undefined ? null : req.authInfo.id;
    const workInfo = await artworkSvc.getArtworkByEditionId(
      id,
      collectorId,
      req.authInfo?.address,
    );
    present(workInfo, req);
    for (let i = 0; i < workInfo.editions.length; i++) {
      present(workInfo.editions[i], req);
    }
    workInfo.hideInvisibleCollectors(collectorId, new LN(req));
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

export { getWorkById, getWorkByEditionId };
