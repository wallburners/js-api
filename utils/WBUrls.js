'use strict';

const root = require('../config').rootURL;

module.exports.collectorImg = function (collectorId) {
  return `${root}/collector/img/${collectorId}.jpg`;
}
