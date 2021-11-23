'use strict';

const transferService = require('../services/BurnTransferService');

module.exports.transferStatus = async function transferStatus(req, res, next) {
  const encryptionStatus = await transferService.transferStatus(
      req.swagger.params.id.value);
  res.send({status: encryptionStatus});
};

module.exports.initTransfer = async function initTransfer(req, res, next) {
  const nonce = await transferService.initTransfer(
      req.swagger.params.id.value, res, next);
  res.send(nonce);
};
