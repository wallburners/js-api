'use strict'

module.exports.getCollectorById = function getCollectorById(req, res, next) {
  res.send({
    message: 'This is the mockup controller for getCollectorById'
  });
};

module.exports.createCollector = function createCollector(req, res, next) {
  res.send({
    message: 'This is the mockup controller for createCollector'
  });
};

module.exports.updateCollector = function updateCollector(req, res, next) {
  res.send({
    message: 'This is the mockup controller for updateCollector'
  });
};