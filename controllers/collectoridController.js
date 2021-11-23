const NotFoundError = require('../utils/NotFoundError');
const ln = require('../utils/LanguageNegotiator');
const collectorSvc = require('../services/CollectorService');
const assetSvc = require('../services/AssetService');

module.exports.getCollectorById = async function getCollectorById(req, res) {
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
      this.fieldsToUpdate += 1;
    }
    if (body.description) {
      this.description = {};
      this.description[ln(req)] = body.description;
      this.fieldsToUpdate += 1;
    }
    if (body.email) {
      this.email = body.email;
      this.fieldsToUpdate += 1;
    }
  }
}

module.exports.updateCollector = async function updateCollector(req, res) {
  const collectorId = req.swagger.params.id.value;
  if (req.authInfo.id !== collectorId) {
    res.status(403).send({
      message: `Not authorized for collector ${collectorId}.`,
    });
    return;
  }
  const updateParam = new UpdateCollectorParam(req);
  if (updateParam.fieldsToUpdate === 0) {
    res.status(400).send({ message: 'No value provided to update collector.' });
    return;
  }
  const collInfo = await collectorSvc.updateCollector(collectorId, updateParam);
  collInfo.description = ln(req, collInfo.description);
  res.send(collInfo);
};

module.exports.updateCollectorAvatar = async function updateCollectorAvatar(
  req,
  res,
) {
  const collectorId = req.swagger.params.id.value;
  if (req.authInfo.id !== collectorId) {
    res.status(403).send({
      message: `Not authorized for collector ${collectorId}.`,
    });
    return;
  }
  const { files } = req.swagger.params.body;
  if (files.length !== 1) {
    res.status(400).send({
      message: `Exactly ONE file expected, got ${files.length}.`,
    });
    return;
  }
  let collInfo;
  try {
    const writeProm = assetSvc.setCollectorImg(collectorId, files[0].buffer);
    collInfo = await collectorSvc.getCollectorById(collectorId);
    collInfo.description = ln(req, collInfo.description);
    await writeProm;
  } catch (err) {
    if (err instanceof assetSvc.UnsupportedFormatError) {
      res.status(400).send({ message: err.message });
      return;
    }
    if (err instanceof NotFoundError) {
      res.status(404).send({ message: err.message });
      return;
    }
    throw err;
  }
  res.send(collInfo);
};
