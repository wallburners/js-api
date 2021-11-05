'use strict'

var varburnidbuyController = require('./burnidbuyControllerService');

module.exports.buyStatus = function buyStatus(req, res, next) {
  varburnidbuyController.buyStatus(req.swagger.params, res, next);
};

module.exports.buy = function buy(req, res, next) {
  varburnidbuyController.buy(req.swagger.params, res, next);
};