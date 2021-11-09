'use strict';

const collectorSvc = require('../services/CollectorService');

module.exports.getCollectorById = async function getCollectorById(req,
    res, next) {
  const collectorInfo = await
      collectorSvc.getCollectorById(req.swagger.params.id.value);
};

module.exports.createCollector = function createCollector(req, res, next) {
  collectorSvc.createCollector(req.swagger.params, res, next);
};

module.exports.updateCollector = function updateCollector(req, res, next) {
  collectorSvc.updateCollector(req.swagger.params, res, next);
};
