'use strict';

const NotFoundError = require('../utils/NotFoundError');
const ln = require('../utils/LanguageNegotiator');
const collectorSvc = require('../services/CollectorService');
const authSvc = require('../services/AuthenticationService');

module.exports.getCollectorById = async function getCollectorById(req,
    res, next) {
  const collectorId = req.swagger.params.id.value;
  try {
    const collectorInfoP = collectorSvc.getCollectorById(collectorId);
    let authInfo;
    try  {
      authInfo = await authSvc.getAuthentication(req.headers['authorization']);
    } catch (err) {
      // Authentication is not mandatory so we just proceed without it
    }
    const collectorInfo = await collectorInfoP;
    collectorInfo.description = ln(collectorInfo.description, req);
    if (!(authInfo && authInfo.id === collectorInfo.id)) {
      delete collectorInfo.email;
    }
    res.send(collectorInfo);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send(`Unknown collector ${req.swagger.params.id.value}`);
    }
  }
};

module.exports.updateCollector = function updateCollector(req, res, next) {
  collectorSvc.updateCollector(req.swagger.params, res, next);
};
