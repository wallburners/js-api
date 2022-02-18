import LN from '../utils/LanguageNegotiator.js';
import logger from '../utils/logger.js';

import xferSvc from '../services/BurnTransferService.js';

async function host(req, res) {
  const authHeader = req.headers.authorization;
  const deviceName = req.swagger.params.body.value.devicename !== undefined
    ? req.swagger.params.body.value.devicename
    : new LN(req).best({ en: 'Unknown', fr: 'Inconnu' });
  try {
    const assetStatus = await xferSvc.host(
      req.swagger.params.id.value,
      req.swagger.params.body.value.signednonce,
      req.swagger.params.body.value.publickey,
      authHeader,
      deviceName,
    );
    res.send({ status: assetStatus });
  } catch (err) {
    if (err instanceof xferSvc.WrongNonceError) {
      res.status(409).send([{ message: err.message }]);
    } else if (err instanceof xferSvc.TransferExpiredError) {
      res.status(409).send([{ message: err.message }]);
    } else if (err instanceof xferSvc.NotOwnerError) {
      res.status(403).send([{ message: 'You don\'t own this burn.' }]);
    } else if (err instanceof xferSvc.NotAppHostingError) {
      res.status(403).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default host;
