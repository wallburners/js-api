'use strict'

var varburnidsignedcopyController = require('./burnidsignedcopyControllerService');

module.exports.signedCopyStatus = function signedCopyStatus(req, res, next) {
  varburnidsignedcopyController.signedCopyStatus(req.swagger.params, res, next);
};

module.exports.orderSignedCopy = function orderSignedCopy(req, res, next) {
  varburnidsignedcopyController.orderSignedCopy(req.swagger.params, res, next);
};