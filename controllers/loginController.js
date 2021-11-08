'use strict';

const logger = require('../utils/logger');

const authSvc = require('../services/AuthenticationService');
const NotFoundError = require('../utils/NotFoundError');

module.exports.login = async function login(req, res, next) {
  let authInfo;
  try {
    authInfo = await authSvc.getAuthentication(req.headers['authorization']);
  } catch (err) {
    logger.info(`not authorized ${err.constructor.name}`);
    if (err instanceof NotFoundError) {
      res.status(403);
      res.send({"message": "No user for this wallet"});
      return;
    }
    if (err instanceof authSvc.InvalidHeader
        || err instanceof authSvc.ExpiredHeader) {
      const challenge = authSvc.createChallenge();
      res.setHeader('WWW-Authenticate',
          `Bearer realm="wbr", challenge="${challenge}"`);
      res.status(401);
      res.send({"error": err});
      return;
    } else {
      throw err;
    }
  }
  res.send({collectorId: authInfo.id, level: authInfo.level});
};
