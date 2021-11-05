'use strict'

var varcollectoridController = require('./collectoridControllerService');

module.exports.getCollectorById = function getCollectorById(req, res, next) {
  varcollectoridController.getCollectorById(req.swagger.params, res, next);
};

module.exports.createCollector = function createCollector(req, res, next) {
  varcollectoridController.createCollector(req.swagger.params, res, next);
};

module.exports.updateCollector = function updateCollector(req, res, next) {
  varcollectoridController.updateCollector(req.swagger.params, res, next);
};