import DuplicateError from '../utils/DuplicateError.js';
import NotFoundError from '../utils/NotFoundError.js';

import logger from '../utils/logger.js';
import present from '../utils/present.js';

import collectorSvc from '../services/CollectorService.js';

async function attachWalletWithLogin(req, res) {
  const { email, password } = req.swagger.params.body.value;
  try {
    const collInfo = await collectorSvc.attachWalletWithLogin(
      req.authInfo.address,
      req.partnerDNS,
      email,
      password,
    );
    present(collInfo, req, true);
    res.send(collInfo);
  } catch (err) {
    if (err instanceof collectorSvc.InvalidAttachSignatureError) {
      logger.warn(err.message);
      res.status(403).send([{ message: err.message }]);
    } else if (err instanceof DuplicateError) {
      logger.warn(err.message);
      res.status(409).send([{ message: err.message }]);
    } else if (err instanceof collectorSvc.WalletAttachedError) {
      logger.warn(err.message);
      res.status(409).send([{ message: err.message }]);
    } else if (err instanceof NotFoundError) {
      logger.warn(err.message);
      res.status(403).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default attachWalletWithLogin;
