'use strict'

var varburnidstopsaleController = require('./burnidstopsaleControllerService');

module.exports.stopSale = function stopSale(req, res, next) {
  varburnidstopsaleController.stopSale(req.swagger.params, res, next);
};