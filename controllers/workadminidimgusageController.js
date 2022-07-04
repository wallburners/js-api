import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import artworkSvc from '../services/ArtworkService.js';
import adminSvc from '../services/AdminService.js';
import assetSvc from '../services/AssetService.js';

async function updateWorkImg(req, res) {
  const adminId = req?.authAdmin?.id;
  if (adminId === null) {
    res.status(403).send([{ message: 'Not authorized' }]);
  } else {
    const workId = parseInt(req.swagger.params.id.value, 10);
    const usage = req.swagger.params.usage.value;
    try {
      const work = await artworkSvc.getAdminWork(workId);
      if (!req.authAdmin.authorized.contract.has(work.contractaddr)) {
        res.status(403).send([{
          message: `User not authorized for contract ${work.contractaddr}`,
        }]);
      } else if (usage === 'list') {
        await assetSvc.setShortArtworkImg(workId, req);
        await adminSvc.auditAction(adminId, `Small image for work ${workId}`);
        res.send({ url: assetSvc.shortArtworkImg(workId, work.dns) });
      } else if (usage === 'banner') {
        await assetSvc.setArtworkImg(workId, req);
        res.send({ url: assetSvc.artworkImg(workId, work.dns) });
        await adminSvc.auditAction(adminId, `Large image for work ${workId}`);
      } else {
        res.status(404).send([{ message: `${usage} is not a valid usage` }]);
      }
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

export default updateWorkImg;
