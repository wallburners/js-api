const { rootURL } = require('../config');

module.exports.collectorImg = function (collectorId) {
  return `${rootURL}/img/collector/${collectorId}.jpg`;
}
