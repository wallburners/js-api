'use strict'

var varburnidputonsaleController = require('./burnidputonsaleControllerService');

module.exports.putOnSale = function putOnSale(req, res, next) {
  varburnidputonsaleController.putOnSale(req.swagger.params, res, next);
};