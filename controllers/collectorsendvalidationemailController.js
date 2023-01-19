import NotFoundError from '../utils/NotFoundError.js';
import logger from '../utils/logger.js';

import collectorSvc from '../services/CollectorService.js';

async function sendValidationEmail(req, res) {
  const collectorId = req.authInfo.id;
  try {
    const collInfo = await collectorSvc.getCollectorById(collectorId, true);
    await collectorSvc.sendValidationEmail(collInfo);
    res.send({});
  } catch (err) {
    if (err instanceof NotFoundError) {
      logger.warn(err.message);
      res.status(401).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default sendValidationEmail;
