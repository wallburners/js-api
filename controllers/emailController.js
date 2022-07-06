import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import prospectSvc from '../services/ProspectService.js';

async function registerEmail(req, res) {
  const { email, tag, workid } = req.swagger.params.body.value;
  try {
    if (workid !== undefined) {
      await prospectSvc.registerEmailForWork(workid, email);
    }
    if (tag !== undefined) {
      await prospectSvc.registerEmailForTag(tag, req.partnerDNS, email);
    }
    res.send(email);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default registerEmail;
