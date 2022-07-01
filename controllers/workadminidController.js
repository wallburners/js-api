import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import artworkSvc from '../services/ArtworkService.js';
import adminSvc from '../services/AdminService.js';

async function getWorkAdmin(req, res) {
  const adminId = req?.authAdmin?.id;
  if (adminId === null) {
    res.status(403).send([{ message: 'Not authorized' }]);
  } else {
    const workId = parseInt(req.swagger.params.id.value, 10);
    try {
      const work = await artworkSvc.getAdminWork(workId);
      if (!req.authAdmin.authorized.contract.has(work.contractaddr)) {
        res.status(403).send([{
          message: `User not authorized for contract ${work.contractaddr}`,
        }]);
      } else {
        res.send(work);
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

async function updateWork(req, res) {
  const adminId = req?.authAdmin?.id;
  if (adminId === null) {
    res.status(403).send([{ message: 'Not authorized' }]);
  } else {
    const workId = parseInt(req.swagger.params.id.value, 10);
    try {
      const oldWork = await artworkSvc.getAdminWork(workId);
      if (!req.authAdmin.authorized.contract.has(oldWork.contractaddr)) {
        res.status(403).send([{
          message: `User not authorized for contract ${oldWork.contractaddr}`,
        }]);
      } else {
        const newWork = await artworkSvc.updateAdminWork(
          workId,
          req.swagger.params.body.value,
        );
        await adminSvc.auditAction(adminId, `Updated work ${workId}`);
        res.send(newWork);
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

export { getWorkAdmin, updateWork };
