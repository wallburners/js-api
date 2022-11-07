import logger from '../utils/logger.js';

import NotFoundError from '../utils/NotFoundError.js';

import authenticationSvc from '../services/AuthenticationService.js';

async function login(req, res, next) {
  if (req.authInfo && req.authInfo.id === undefined) {
    res.status(403);
    res.send([{ message: 'No user for this wallet' }]);
    next();
  } else {
    res.send({ collectorId: req.authInfo.id, level: req.authInfo.level });
  }
}

async function loginWithPassword(req, res) {
  const body = req.swagger.params.body.value;
  try {
    const result = await authenticationSvc.loginWithPassword(
      req.partnerDNS,
      body.email,
      body.password,
    );
    res.send(result);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(401);
      res.send([{ message: 'No user for this email/pwd' }]);
    } else {
      logger.error(`Problem on login with pwd: ${err.stack}`);
      res.status(500).send({ message: err.message });
    }
  }
}

export {
  login,
  loginWithPassword,
};
