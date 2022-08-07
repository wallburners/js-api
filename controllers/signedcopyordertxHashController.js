import NotFoundError from '../utils/NotFoundError.js';

import signedCopySvc from '../services/SignedCopyService.js';
import contractSvc from '../services/ContractService.js';

async function getSignedCopy(req, res) {
  const txHash = req.swagger.params.txHash.value;
  try {
    const scInfo = await signedCopySvc.getSignedCopyByTxHash(txHash);
    if (req.authInfo.id !== scInfo.collectorid) {
      res.status(404).send([{ message: `You did not create order ${txHash}` }]);
    } else {
      res.send(scInfo);
    }
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else {
      res.status(500).send([{ message: err.message }]);
    }
  }
}

const wbCAddr = (await contractSvc.getWBRContract()).addr;

class SignedCopyParam {
  constructor(req) {
    const body = req.swagger.params.body.value;
    this.collectorid = req.authInfo.id;
    this.address = body.address;
    this.comment = body.comment;
    this.width = body.width;
    this.height = body.height;
  }
}

async function orderSignedCopy(req, res) {
  const txHash = req.swagger.params.txHash.value;
  const params = new SignedCopyParam(req);
  const burnId = req.swagger.params.body.value.burnid;
  const contractAddr = req.swagger.params.body.value.contractaddr ?? wbCAddr;
  try {
    const scInfo = await signedCopySvc.createOrUpdateSignedCopy(
      txHash,
      contractAddr,
      burnId,
      params,
    );
    res.send(scInfo);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else if (err instanceof signedCopySvc.NotOwnerError) {
      res.status(403).send([{ message: err.message }]);
    } else if (err instanceof signedCopySvc.InvalidChangeForStatusError) {
      res.status(409).send([{ message: err.message }]);
    } else {
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export { getSignedCopy, orderSignedCopy };
