import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import prospectSvc from '../services/ProspectService.js';

async function registerEmailForWork(req, res) {
  const artworkId = parseInt(req.swagger.params.id.value, 10);
  const email = req.swagger.params.body.value;
  try {
    await prospectSvc.registerEmailForWork(artworkId, email);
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

export default registerEmailForWork;
