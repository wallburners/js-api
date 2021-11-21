const authSvc = require('../services/AuthenticationService');
const web3 = require('../utils/web3');
const logger = require('../utils/logger');
const NotFoundError = require('../utils/NotFoundError');

module.exports.wbrAuth = async function wbrAuth(req, secDef, token, next) {
  let authInfo;
  try {
    authInfo = await authSvc.getAuthentication(req.headers['authorization']);
  } catch (err) {
    if (secDef.rolesArr.includes('public')) {
      logger.debug(`not authentified but public role`);
      next();
      return;
    }
    logger.info(`not authentified ${err.constructor.name}`);
    if (err instanceof authSvc.InvalidHeader
        || err instanceof authSvc.ExpiredHeader) {
      const challenge = authSvc.createChallenge();
      req.res.setHeader(
        'WWW-Authenticate',
        `Bearer realm="wbr", challenge="${challenge}"`
      );
      next(req.res.status(401).send({error: err}));
      return;
    } else {
      throw err;
    }
  }
  req.authInfo = authInfo;
  const strongOnly = secDef.rolesArr.length === 1
    && secDef.rolesArr[0] === 'strong';
  if (strongOnly && authInfo.level === 'weak') {
    const challenge = authSvc.createChallenge();
    req.res.setHeader(
      'WWW-Authenticate',
      `Bearer realm="wbr", challenge="${challenge}"`
    );
    next(req.res.status(401).send({error: 'strong authentication required'}));
    return;
  }
  next();
}
