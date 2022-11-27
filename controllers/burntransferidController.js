import logger from '../utils/logger.js';

import NotFoundError from '../utils/NotFoundError.js';
import LN from '../utils/LanguageNegotiator.js';

import transferSvc from '../services/BurnTransferService.js';
import burnSvc from '../services/BurnService.js';
import contractSvc from '../services/ContractService.js';

async function transferStatus(req, res) {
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
    } else {
      editionId = req.swagger.params.editionId.value;
      rank = req.swagger.params.rank.value;
    }
    const encryptionStatus = await transferSvc.transferStatus(editionId, rank);
    res.send({ status: encryptionStatus });
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

async function initTransfer(req, res) {
  try {
    const userId = req.authInfo.id;
    if (userId === undefined) {
      res.status(403).send([{ message: 'No user identified for transfer' }]);
      return;
    }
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
    } else {
      editionId = req.swagger.params.editionId.value;
      rank = req.swagger.params.rank.value;
      const { tokenid } = await burnSvc.getContractAndNFT(editionId, rank);
      if (!tokenid && req.authInfo.level !== 'strong') {
        res.status(401).send([{
          message: 'Non minted burns require strong authentication.',
        }]);
        return;
      }
    }
    const nonce = await transferSvc.initTransfer(
      editionId,
      rank,
      userId,
      new LN(req),
      req.authInfo.level,
    );
    res.send(nonce);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else if (err instanceof transferSvc.NotOwnerError) {
      res.status(403).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

async function unhost(req, res) {
  try {
    const userId = req.authInfo.id;
    if (userId === undefined) {
      res.status(403).send([{ message: 'No user for this wallet' }]);
      return;
    }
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
    } else {
      editionId = req.swagger.params.editionId.value;
      rank = req.swagger.params.rank.value;
    }
    const encryptionStatus = await transferSvc.unhost(
      editionId,
      rank,
      userId,
    );
    res.send({ status: encryptionStatus });
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else if (err instanceof transferSvc.NotOwnerError) {
      res.status(403).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export { transferStatus, initTransfer, unhost };
