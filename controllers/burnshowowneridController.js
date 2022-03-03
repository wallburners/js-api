import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import burnSvc from '../services/BurnService.js';

async function changeShowOwner(req, res) {
  const burnId = req.swagger.params.id.value;
  const userId = req.authInfo.id;
  const showOwner = req.swagger.params.body.value.showowner;
  try {
    const newShowOwner = await burnSvc.setShowOwner(burnId, userId, showOwner);
    res.send(newShowOwner);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else if (err instanceof burnSvc.NotOwnerError) {
      res.status(403).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default changeShowOwner;
