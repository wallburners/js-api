import logger from '../utils/logger.js';

import burnSvc from '../services/BurnService.js';

async function getMyBurns(req, res) {
  if (req.authInfo.id === undefined) {
    res.status(403).send([{ message: 'Must create collector.' }]);
  } else {
    try {
      const burnList = await burnSvc.getMyBurns(req.authInfo.id);
      res.send({ moreavailable: false, works: burnList });
    } catch (err) {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default getMyBurns;
