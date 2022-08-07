import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import assetSvc from '../services/AssetService.js';
import burnSvc from '../services/BurnService.js';
import contractSvc from '../services/ContractService.js';

async function getExclusiveContent(req, res) {
  const pubKey = req.swagger.params.devicePubKey.value;
  const nftId = req.swagger.params.id?.value;
  try {
    let editionId;
    let rank;
    let contractAddr;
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
    const exclContent = await assetSvc.getExclusiveContent(
      editionId,
      rank,
      pubKey,
    );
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
