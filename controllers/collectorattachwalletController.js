import DuplicateError from '../utils/DuplicateError.js';

import logger from '../utils/logger.js';
import present from '../utils/present.js';
import LN from '../utils/LanguageNegotiator.js';

import collectorSvc from '../services/CollectorService.js';

async function getAttachWalletChallenge(req, res) {
  const collectorId = req.authInfo.id;
  try {
    const challenge = await collectorSvc.createAttachWalletChallenge(
      collectorId,
      new LN(req),
    );
    res.send({ challenge });
  } catch (err) {
    if (err instanceof collectorSvc.WalletAttachedError) {
      logger.warn(err.message);
      res.status(409).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

async function attachWallet(req, res) {
  const { challenge, signature } = req.swagger.params.body.value;
  try {
    const collInfo = await collectorSvc.attachWallet(
      req.authInfo.id,
      challenge,
      signature,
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
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export { attachWallet, getAttachWalletChallenge };
