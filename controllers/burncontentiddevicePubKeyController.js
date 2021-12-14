import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import assetSvc from '../services/AssetService.js';

async function getExclusiveContent(req, res) {
  const burnId = req.swagger.params.id.value;
  const pubKey = req.swagger.params.devicePubKey.value;
  try {
    const exclContent = await assetSvc.getExclusiveContent(burnId, pubKey);
    res.status(200).send(exclContent);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default getExclusiveContent;
