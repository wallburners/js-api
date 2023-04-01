import { OAuth2Client } from 'google-auth-library';

import logger from '../utils/logger.js';
import LN from '../utils/LanguageNegotiator.js';

import config from '../config.js';

import authSvc from '../services/AuthenticationService.js';
import adminSvc from '../services/AdminService.js';

async function wbrAuth(req, secDef, token, next) {
  let authInfo;
  const ln = new LN(req);
  try {
    const authorizationHdr = req.headers.authorization;
    authInfo = await authSvc.getAuthentication(
      authorizationHdr,
      ln.best(),
      req.partnerDNS,
    );
  } catch (err) {
    if (secDef.rolesArr.includes('public')) {
      logger.debug('not authentified but public role');
      next();
      return;
    }
    logger.info(`not authentified ${err.constructor.name}`);
    if (err instanceof authSvc.InvalidHeaderError
        || err instanceof authSvc.ExpiredHeaderError) {
      const connectMsg = ln.bestForKey('connect');
      const challenge = authSvc.createChallenge(connectMsg);
      req.res.setHeader(
        'WWW-Authenticate',
        `Bearer realm="wbr", challenge="${challenge}"`,
      );
      next(req.res.status(401).send([{ error: err }]));
      return;
    }
    next(req.res.status(500).send([{ error: err }]));
    return;
  }
  req.authInfo = authInfo;
  const strongOnly = secDef.rolesArr.length === 1
    && secDef.rolesArr[0] === 'strong';
  if (strongOnly && authInfo.level === 'weak') {
    const extraSecurityMsg = ln.bestForKey('strongauthentication');
    const challenge = authSvc.createChallenge(extraSecurityMsg);
    req.res.setHeader(
      'WWW-Authenticate',
      `Bearer realm="wbr", challenge="${challenge}"`,
    );
    next(req.res.status(401).send([{
      error: 'strong authentication required',
    }]));
    return;
  }
  next();
}

const G_CLIENT_ID = '115142756870-s1q4s5i2880h0im6hh5apq4k1ol1u7ab.apps.googleusercontent.com';
const googleClient = new OAuth2Client(G_CLIENT_ID);
async function googleAuth(req, secDef, token, next) {
  try {
    const bearerFree = token.slice(7);
    logger.debug(`Checking google auth ${bearerFree}`);
    const ticket = await googleClient.verifyIdToken({
      idToken: bearerFree,
      audience: G_CLIENT_ID,
    });
    const { email } = ticket.getPayload();
    logger.debug(`Google says it's ${email}`);
    req.authAdmin = await adminSvc.getAdminByEmail(email);
  } catch (err) {
    logger.error(err.stack);
    if (config.env === 'dev'
      && (/Token used too late/.test(err.message)
        || /No pem found for envelope/.test(err.message)
      )
    ) {
      logger.error('Bypassing Google expiry (dev) - forcing it to antoine@wb');
      req.authAdmin = await adminSvc.getAdminByEmail('antoine@wallburners.art');
      next();
      return;
    }
    next(req.res.status(403).send([{ error: err }]));
    return;
  }
  next();
}

export { wbrAuth, googleAuth };
