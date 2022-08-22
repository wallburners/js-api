import logger from '../utils/logger.js';

import signedCopySvc from '../services/SignedCopyService.js';
import contractSvc from '../services/ContractService.js';
import burnSvc from '../services/BurnService.js';

async function getSignedCopyOffers(req, res) {
  const nftId = req.swagger.params.burnId?.value;
  try {
    let contractAddr;
    let editionId;
    let rank;
    if (nftId) {
      // DEPRECATED. death@3.0.0
      ({ addr: contractAddr } = await contractSvc.getWBRContract());
      const burnInfo = await burnSvc.getBurnInfoByContractAndNFT(
        contractAddr,
        nftId,
      );
      ({ editions: [{ id: editionId, burns: [{ rank }] }] } = burnInfo);
    } else {
      editionId = req.swagger.params.editionId.value;
      rank = req.swagger.params.rank.value;
    }
    const offers = await signedCopySvc.getSignedCopyOffers(
      editionId,
      rank,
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
