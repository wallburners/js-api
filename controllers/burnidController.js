import logger from '../utils/logger.js';
import present from '../utils/present.js';
import NotFoundError from '../utils/NotFoundError.js';
import LN from '../utils/LanguageNegotiator.js';

import burnSvc from '../services/BurnService.js';
import contractSvc from '../services/ContractService.js';

async function getBurnInfoById(req, res) {
  // DEPRECATED. death@3.0.0
  try {
    const collectorId = req.authInfo === undefined ? null : req.authInfo.id;
    const contract = await contractSvc.getWBRContract();
    const burn = await burnSvc.getBurnInfoByContractAndNFT(
      contract.addr,
      req.swagger.params.id.value,
      collectorId,
    );
    present(burn, req);
    for (let i = 0; i < burn.editions.length; i += 1) {
      present(burn.editions[i], req);
    }
    burn.hideInvisibleCollectors(collectorId, new LN(req));
    res.send(burn);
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

export default getBurnInfoById;
