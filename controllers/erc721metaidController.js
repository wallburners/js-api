import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';
import LN from '../utils/LanguageNegotiator.js';

import Burn from '../models/Burn.js';

import burnSvc from '../services/BurnService.js';

async function getERC721Meta(req, res) {
  try {
    const burnId = Burn.toBurnId(req.swagger.params.id.value);
    const contractName = req.swagger.params.contract?.value;
    const meta = await burnSvc.getERC721Meta(contractName, burnId);
    const ln = new LN(req);
    meta.description = ln.best(meta.description) ?? '';
    res.send(meta);
  } catch (err) {
    if (err instanceof NotFoundError) {
      logger.warn(err.stack);
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.warn(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default getERC721Meta;
