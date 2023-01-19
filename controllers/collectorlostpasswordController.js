import NotFoundError from '../utils/NotFoundError.js';
import logger from '../utils/logger.js';
import present from '../utils/present.js';

import collectorSvc from '../services/CollectorService.js';

async function sendLostPasswordEmail(req, res) {
  const { email } = req.swagger.params.body.value;
  try {
    await collectorSvc.sendLostPasswordEmail(email, req.partnerDNS);
    res.send({});
  } catch (err) {
    if (err instanceof NotFoundError) {
      logger.warn(err.message);
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

async function resetPassword(req, res) {
  const { token, password } = req.swagger.params.body.value;
  try {
    const collInfo = await collectorSvc.resetPassword(token, password);
    present(collInfo, req, true);
    res.send(collInfo);
  } catch (err) {
    if (err instanceof collectorSvc.InvalidTokenError) {
      logger.warn(err.message);
      res.status(403).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export { sendLostPasswordEmail, resetPassword };
