'use strict';

const NotFoundError = require('../utils/NotFoundError');
const ln = require('../utils/LanguageNegotiator');
const collectorSvc = require('../services/CollectorService');

module.exports.getCollectorById = async function getCollectorById(req,
    res, next) {
  const collectorId = req.swagger.params.id.value;
  try {
    const collectorInfoP = collectorSvc.getCollectorById(collectorId);
    const collectorInfo = await collectorInfoP;
    collectorInfo.description = ln(req, collectorInfo.description);
    if (!(req.authInfo && req.authInfo.id === collectorInfo.id)) {
      delete collectorInfo.email;
    }
    res.send(collectorInfo);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send(`Unknown collector ${req.swagger.params.id.value}`);
    }
  }
};

class UpdateCollectorParam {
  constructor(req) {
    const body = req.swagger.params.body.value;
    this.fieldsToUpdate = 0;
    if (body.name) {
      this.name = body.name;
      this.fieldsToUpdate++;
    }
    if (body.description) {
      this.description = {};
      this.description[ln(req)] = body.description;
      this.fieldsToUpdate++;
    }
    if (body.email) {
      this.email = body.email;
      this.fieldsToUpdate++;
    }
  }
}

module.exports.updateCollector =
    async function updateCollector(req, res, next) {
  const collectorId = req.swagger.params.id.value;
  if (req.authInfo.id !== collectorId) {
    res.status(403).send(`Not authenticated for collector ${collectorId}`);
    return;
  }
  const updateParam = new UpdateCollectorParam(req);
  if (updateParam.fieldsToUpdate === 0) {
    res.status(400).send('Nothing to update.');
    return;
  }
  const collInfo = await collectorSvc.updateCollector(collectorId, updateParam);
  collInfo.description = ln(req, collInfo.description);
  res.send(collInfo);
};
