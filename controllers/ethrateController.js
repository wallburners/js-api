'use strict'

var varethrateController = require('./ethrateControllerService');

module.exports.getETHRate = function getETHRate(req, res, next) {
  varethrateController.getETHRate(req.swagger.params, res, next);
};