'use strict'

var varcollectorcollectorIdworksController = require('./collectorcollectorIdworksControllerService');

module.exports.findWorkByCollector = function findWorkByCollector(req, res, next) {
  varcollectorcollectorIdworksController.findWorkByCollector(req.swagger.params, res, next);
};