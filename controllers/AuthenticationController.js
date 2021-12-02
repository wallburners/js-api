import logger from '../utils/logger.js';

import authSvc from '../services/AuthenticationService.js';

async function wbrAuth(req, secDef, token, next) {
  let authInfo;
  try {
    authInfo = await authSvc.getAuthentication(req.headers.authorization);
  } catch (err) {
    if (secDef.rolesArr.includes('public')) {
      logger.debug('not authentified but public role');
      next();
      return;
    }
    logger.info(`not authentified ${err.constructor.name}`);
    if (err instanceof authSvc.InvalidHeaderError
        || err instanceof authSvc.ExpiredHeaderError) {
      const challenge = authSvc.createChallenge();
      req.res.setHeader(
        'WWW-Authenticate',
        `Bearer realm="wbr", challenge="${challenge}"`,
      );
      //  Allow JS  browsers to get it during dev.
      req.res.setHeader('Access-Control-Expose-Headers', 'WWW-Authenticate');
      next(req.res.status(401).send({ error: err }));
      return;
    }
    throw err;
  }
  req.authInfo = authInfo;
  const strongOnly = secDef.rolesArr.length === 1
    && secDef.rolesArr[0] === 'strong';
  if (strongOnly && authInfo.level === 'weak') {
    const challenge = authSvc.createChallenge();
    req.res.setHeader(
      'WWW-Authenticate',
      `Bearer realm="wbr", challenge="${challenge}"`,
    );
    //  Allow JS  browsers to get it during dev.
    req.res.setHeader('Access-Control-Expose-Headers', 'WWW-Authenticate');
    next(req.res.status(401).send({ error: 'strong authentication required' }));
    return;
  }
  next();
}

export default wbrAuth;
