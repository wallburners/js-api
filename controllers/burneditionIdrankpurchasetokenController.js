const buySvc = require('../services/BuyService');
const authSvc = require('../services/AuthenticationService');

module.exports.purchaseToken = async function purchaseToken(req, res, next) {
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
  const edId = parseInt(req.swagger.params.editionId.value.substring(2), 16);
  const rank = parseInt(req.swagger.params.rank.value.substring(2), 16);
  const purchaseToken = await buySvc.purchaseToken(edId, rank);
  res.send(purchaseToken);
};
