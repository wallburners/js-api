import transferSvc from '../services/BurnTransferService.js';

async function transferStatus(req, res) {
  const encryptionStatus = await transferSvc.transferStatus(
    req.swagger.params.id.value,
  );
  res.send({ status: encryptionStatus });
}

async function initTransfer(req, res) {
  const nonce = await transferSvc.initTransfer(req.swagger.params.id.value);
  res.send(nonce);
}

export { transferStatus, initTransfer };
