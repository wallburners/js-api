import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import tagSvc from '../services/TagService.js';
import adminSvc from '../services/AdminService.js';

async function tagWork(req, res) {
  const adminId = req?.authAdmin?.id;
  if (adminId === null) {
    res.status(403).send([{ message: 'Not authorized' }]);
  } else {
    const artworkId = parseInt(req.swagger.params.id.value, 10);
    const tag = req.swagger.params.tag.value;
    try {
      await tagSvc.addArtworkTag(artworkId, tag);
      await adminSvc.auditAction(adminId, `Tag w/${artworkId} with ${tag}`);
      res.send({});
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

async function untagWork(req, res) {
  const adminId = req?.authAdmin?.id;
  if (adminId === null) {
    res.status(403).send([{ message: 'Not authorized' }]);
  } else {
    const artworkId = parseInt(req.swagger.params.id.value, 10);
    const tag = req.swagger.params.tag.value;
    try {
      await tagSvc.removeArtworkTag(artworkId, tag);
      await adminSvc.auditAction(adminId, `Remove ${tag} from w/${artworkId}`);
      res.send({});
    } catch (err) {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export { tagWork, untagWork };
