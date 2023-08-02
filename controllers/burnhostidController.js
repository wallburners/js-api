import LN from '../utils/LanguageNegotiator.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';
import present from '../utils/present.js';

import xferSvc from '../services/BurnTransferService.js';
import burnSvc from '../services/BurnService.js';
import contractSvc from '../services/ContractService.js';
import assetSvc from '../services/AssetService.js';

async function host(req, res) {
  const authHeader = req.headers.authorization;
  const deviceName = req.swagger.params.body.value.devicename !== undefined
    ? req.swagger.params.body.value.devicename
    : new LN(req).best({ en: 'Unknown', fr: 'Inconnu' });
  try {
    let editionId;
    let rank;
    let contractAddr;
    const nftId = req.swagger.params.id?.value;
    if (nftId) {
      // DEPRECATED. death@3.0.0
      ({ addr: contractAddr } = await contractSvc.getWBRContract());
      const burnInfo = await burnSvc.getBurnInfoByContractAndNFT(
        contractAddr,
        nftId,
      );
      ({ editions: [{ id: editionId, burns: [{ rank }] }] } = burnInfo);
    }
    const burnInfo = await xferSvc.host(
      editionId,
      rank,
      req.swagger.params.body.value.signednonce,
      req.swagger.params.body.value.publickey,
      authHeader,
      deviceName,
    );
    if (nftId) {
      res.send({ status: 'encryption-in-progress' });
    } else {
      present(burnInfo, req);
      for (let i = 0; i < burnInfo.editions.length; i += 1) {
        present(burnInfo.editions[i], req);
      }
      res.send(burnInfo);
    }
  } catch (err) {
    if (err instanceof xferSvc.WrongNonceError) {
      res.status(409).send([{ message: err.message }]);
    } else if (err instanceof NotFoundError) {
      // DEPRECATED - death@3.0.0
      res.status(409).send([{ message: err.message }]);
    } else if (err instanceof xferSvc.TransferExpiredError) {
      res.status(409).send([{ message: err.message }]);
    } else if (err instanceof assetSvc.EncryptionInProgressError) {
      res.status(409).send([{ message: err.message }]);
    } else if (err instanceof xferSvc.NotOwnerError) {
      res.status(403).send([{ message: 'You don\'t own this burn.' }]);
    } else if (err instanceof xferSvc.NotAppHostingError) {
      res.set(
        'WWW-Authenticate',
        `Bearer realm="app",challenge="${err.challenge}"`,
      ).status(401).send([{ message: err.message, regenKey: err.regenKey }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default host;
