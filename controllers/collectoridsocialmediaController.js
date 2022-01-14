import { marked } from 'marked';

import ln from '../utils/LanguageNegotiator.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import collectorSvc from '../services/CollectorService.js';

async function addSocialMedia(req, res) {
  const collectorId = req.swagger.params.id.value;
  const media = req.swagger.params.media.value;
  const { profile, proof } = req.swagger.params.body.value;
  if (req.authInfo.id !== collectorId) {
    res.status(403);
    res.send([{ message: `Not authorized for collector ${collectorId}.` }]);
    return;
  }
  if (proof === undefined) {
    res.status(403);
    res.send([{ message: `Bad proof ${collectorId}/${media}/${profile}.` }]);
    return;
  }
  try {
    logger.debug(`Going social: ${collectorId}+=${media}/${profile}`);
    const collInfo = await collectorSvc.setSocialMedia(
      collectorId,
      media,
      profile,
    );
    collInfo.description = marked.parse(ln(req, collInfo.description));
    res.send(collInfo);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

async function deleteSocialMedia(req, res) {
  const collectorId = req.swagger.params.id.value;
  const media = req.swagger.params.media.value;
  if (req.authInfo.id !== collectorId) {
    res.status(403);
    res.send([{ message: `Not allowed for collector ${collectorId}.` }]);
    return;
  }
  try {
    logger.debug(`Anti-social: ${collectorId}-=${media}`);
    const collInfo = await collectorSvc.removeSocialMedia(collectorId, media);
    collInfo.description = marked.parse(ln(req, collInfo.description));
    res.send(collInfo);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export { addSocialMedia, deleteSocialMedia };
