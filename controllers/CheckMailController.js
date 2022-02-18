import logger from '../utils/logger.js';

import config from '../config.js';

import collectorSvc from '../services/CollectorService.js';

async function checkMail(req, res) {
  const { token } = req.params;
  try {
    await collectorSvc.validateEmail(token);
    res.redirect(302, config.rootURL);
  } catch (err) {
    logger.error(err);
    logger.error(`Error stack: ${err.stack}`);
    res.status(500).send('Something went very wrong, please contact support.');
  }
}

export default checkMail;
