import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import artworkSvc from '../services/ArtworkService.js';
import adminSvc from '../services/AdminService.js';

async function createArtwork(req, res) {
  const adminId = req?.authAdmin?.id;
  if (adminId === null) {
    res.status(403).send([{ message: 'Not authorized' }]);
  } else {
    logger.debug(`Creating work - authentified ${adminId}`);
    const contractAddr = req.swagger.params?.body?.value?.contractaddr;
    if (!req.authAdmin.authorized.contract.has(contractAddr)) {
      res.status(403).send([{
        message: `User not authorized for contract ${contractAddr}`,
      }]);
    } else {
      try {
        const workId = await artworkSvc.createArtwork(
          req.swagger.params.body.value,
        );
        await adminSvc.auditAction(adminId, `Created work ${workId}`);
        try {
          const adminWork = await artworkSvc.getAdminWork(workId);
          res.send(adminWork);
        } catch (err) {
          logger.error(err.stack);
          res.status(500).send([{ message: err.message }]);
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
}

export default createArtwork;
