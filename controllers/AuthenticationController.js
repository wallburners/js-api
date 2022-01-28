import logger from '../utils/logger.js';
import LN from '../utils/LanguageNegotiator.js';

import authSvc from '../services/AuthenticationService.js';

async function wbrAuth(req, secDef, token, next) {
  let authInfo;
  const ln = new LN(req);
  try {
    const authorizationHdr = req.headers.authorization;
    authInfo = await authSvc.getAuthentication(authorizationHdr, ln.best());
  } catch (err) {
    if (secDef.rolesArr.includes('public')) {
      logger.debug('not authentified but public role');
      next();
      return;
    }
    logger.info(`not authentified ${err.constructor.name}`);
    if (err instanceof authSvc.InvalidHeaderError
        || err instanceof authSvc.ExpiredHeaderError) {
      const challenge = authSvc.createChallenge(ln);
      req.res.setHeader(
        'WWW-Authenticate',
        `Bearer realm="wbr", challenge="${challenge}"`,
      );
      next(req.res.status(401).send([{ error: err }]));
      return;
    }
    throw err;
  }
  req.authInfo = authInfo;
  const strongOnly = secDef.rolesArr.length === 1
    && secDef.rolesArr[0] === 'strong';
  if (strongOnly && authInfo.level === 'weak') {
    const challenge = authSvc.createChallenge(ln);
    req.res.setHeader(
      'WWW-Authenticate',
      `Bearer realm="wbr", challenge="$${challenge}"`,
    );
    next(req.res.status(401).send([{
      error: 'strong authentication required',
    }]));
    return;
  }
  next();
}

export default wbrAuth;
