import logger from '../utils/logger.js';
import present from '../utils/present.js';
import NotFoundError from '../utils/NotFoundError.js';
import LN from '../utils/LanguageNegotiator.js';

import editionSvc from '../services/EditionService.js';

async function getEditionInfo(req, res) {
  const edId = req.swagger.params.id.value;
  try {
    const collectorId = req.authInfo?.id;
    const work = await editionSvc.getEditionInfo(
      edId,
      collectorId,
      req.authInfo?.address,
    );
    present(work, req);
    present(work.editions[0], req);
    work.hideInvisibleCollectors(collectorId, new LN(req));
    res.send(work);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default getEditionInfo;
