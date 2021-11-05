'use strict';

const burnTransferService = require('../services/BurnTransferService');

module.exports.host = async function host(req, res, next) {
  const assetStatus = await burnTransferService.host(
      req.swagger.params.id.value,
      req.swagger.params.body.value.signednonce,
      req.swagger.params.body.value.privateKey,
      req.swagger.params.body.value.publicKey);
  res.send({status: assetStatus});
};
