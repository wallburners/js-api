import NotFoundError from '../utils/NotFoundError.js';

import logger from '../utils/logger.js';
import present from '../utils/present.js';
import LN from '../utils/LanguageNegotiator.js';

import collectorSvc from '../services/CollectorService.js';
import assetSvc from '../services/AssetService.js';

async function getCollectorById(req, res) {
  const collectorId = req.swagger.params.id.value;
  try {
    const selfView = req.authInfo && req.authInfo.id === collectorId;
    const collectorInfo = await collectorSvc.getCollectorById(
      collectorId, selfView,
    );
    present(collectorInfo, req, selfView);
    if (!selfView) {
      delete collectorInfo.email;
    }
    res.send(collectorInfo);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    }
  }
}

class UpdateCollectorParam {
  constructor(req) {
    const body = req.swagger.params.body.value;
    this.fieldsToUpdate = 0;
    if (body.name) {
      this.name = body.name;
      this.fieldsToUpdate += 1;
    }
    if (body.rawdescription) {
      this.description = {};
      this.description[new LN(req).best()] = body.rawdescription;
      this.fieldsToUpdate += 1;
    }
    if (body.email) {
      this.email = body.email;
      this.fieldsToUpdate += 1;
    }
  }
}

async function updateCollector(req, res) {
  const collectorId = req.swagger.params.id.value;
  if (req.authInfo.id !== collectorId) {
    res.status(403).send([{
      message: `Not authorized for collector ${collectorId}.`,
    }]);
    return;
  }
  const updateParam = new UpdateCollectorParam(req);
  if (updateParam.fieldsToUpdate === 0) {
    res.status(400).send([{
      message: 'No value provided to update collector.',
    }]);
    return;
  }
  try {
    const collInfo = await collectorSvc.updateCollector(
      collectorId,
      updateParam,
    );
    present(collInfo, req, true);
    res.send(collInfo);
  } catch (err) {
    logger.error(err.stack);
    res.status(500).send([{ message: err.message }]);
  }
}

async function updateCollectorAvatar(req, res) {
  const collectorId = req.swagger.params.id.value;
  if (req.authInfo.id !== collectorId) {
    res.status(403).send([{
      message: `Not authorized for collector ${collectorId}.`,
    }]);
    return;
  }
  if (req.files.length !== 1) {
    res.status(400).send([{
      message: `Exactly ONE file expected, got ${req.files.length}.`,
    }]);
    return;
  }
  let collInfo;
  try {
    const writeProm = assetSvc.setCollectorImg(
      collectorId,
      req.files[0].buffer,
    );
    collInfo = await collectorSvc.getCollectorById(collectorId);
    present(collInfo, req, true);
    await writeProm;
    res.send(collInfo);
  } catch (err) {
    if (err instanceof assetSvc.UnsupportedFormatError) {
      res.status(400).send([{ message: err.message }]);
      return;
    }
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
      return;
    }
    logger.error(err.stack);
    res.status(500).send([{ message: err.message }]);
  }
}

export { getCollectorById, updateCollectorAvatar, updateCollector };
