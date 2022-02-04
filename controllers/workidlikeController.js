import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import likeSvc from '../services/LikeService.js';

async function likeWork(req, res) {
  if (req.authInfo && req.authInfo.id === undefined) {
    res.status(403).send([{ message: 'No user for this wallet' }]);
  } else {
    const artworkId = parseInt(req.swagger.params.id.value, 10);
    try {
      const newCount = await likeSvc.like(artworkId, req.authInfo.id);
      res.send(newCount);
    } catch (err) {
      if (err instanceof NotFoundError) {
        res.status(404).send([{ message: err.message }]);
      } else {
        logger.error(err.stack);
        res.status(500).send([{ message: err.message }]);
      }
    }
  }
}

async function unlikeWork(req, res) {
  if (req.authInfo && req.authInfo.id === undefined) {
    res.status(403).send([{ message: 'No user for this wallet' }]);
  } else {
    const artworkId = parseInt(req.swagger.params.id.value, 10);
    try {
      const newCount = await likeSvc.unlike(artworkId, req.authInfo.id);
      res.send(newCount);
    } catch (err) {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

async function liked(req, res) {
  const collectorId = req.authInfo === undefined ? null : req.authInfo.id;
  const artworkId = parseInt(req.swagger.params.id.value, 10);
  try {
    const likeCountInfo = await likeSvc.likeCount(artworkId, collectorId);
    res.send(likeCountInfo);
  } catch (err) {
    logger.error(err.stack);
    res.status(500).send([{ message: err.message }]);
  }
}

export { likeWork, unlikeWork, liked };
