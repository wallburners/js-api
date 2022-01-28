import logger from '../utils/logger.js';

import NotFoundError from '../utils/NotFoundError.js';
import LN from '../utils/LanguageNegotiator.js';

import transferSvc from '../services/BurnTransferService.js';

async function transferStatus(req, res) {
  try {
    const encryptionStatus = await transferSvc.transferStatus(
      req.swagger.params.id.value,
    );
    res.send({ status: encryptionStatus });
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

async function initTransfer(req, res) {
  try {
    const userId = req.authInfo.id;
    if (userId === undefined) {
      res.status(403).send([{ message: 'No user for this wallet' }]);
      return;
    }
    const nonce = await transferSvc.initTransfer(
      req.swagger.params.id.value, userId, new LN(req),
    );
    res.send(nonce);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else if (err instanceof transferSvc.NotOwnerError) {
      res.status(403).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

async function unhost(req, res) {
  try {
    const userId = req.authInfo.id;
    if (userId === undefined) {
      res.status(403).send([{ message: 'No user for this wallet' }]);
      return;
    }
    const encryptionStatus = await transferSvc.unhost(
      req.swagger.params.id.value,
      userId,
    );
    res.send({ status: encryptionStatus });
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else if (err instanceof transferSvc.NotOwnerError) {
      res.status(403).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export { transferStatus, initTransfer, unhost };
