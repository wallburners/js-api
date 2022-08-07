import logger from '../utils/logger.js';

import signedCopySvc from '../services/SignedCopyService.js';
import contractSvc from '../services/ContractService.js';

async function getSignedCopyOffers(req, res) {
  let burnId = req.swagger.params.burnId?.value;
  let contractAddr;
  try {
    if (burnId) {
      // DEPRECATED. death@3.0.0
      contractAddr = (await contractSvc.getWBRContract()).addr;
    } else {
      contractAddr = req.swagger.params.contract?.value;
      burnId = req.swagger.params.id?.value;
    }
    const offers = await signedCopySvc.getSignedCopyOffers(
      contractAddr,
      burnId,
      req.authInfo.id,
    );
    res.send(offers);
  } catch (err) {
    if (err instanceof signedCopySvc.NotOwnerError) {
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default getSignedCopyOffers;
