var burnSvc = require('../services/BurnService');
var web3 = require('../utils/web3');

async function authent(req, res, requiredLevel) {
  let authInfo;
  try {
    authInfo = await authSvc.getAuthentication(req.headers['authorization']);
  } catch (err) {
    logger.info(`not authorized ${err.constructor.name}`);
    if (err instanceof NotFoundError) {
      res.status(403);
      res.send({"message": "No user for this wallet"});
      return null;
    }
    if (err instanceof authSvc.InvalidHeader
        || err instanceof authSvc.ExpiredHeader) {
      const challenge = authSvc.createChallenge();
      res.setHeader('WWW-Authenticate',
          `Bearer realm="wbr", challenge="${challenge}"`);
      res.status(401);
      res.send({error: err});
      return null;
    } else {
      throw err;
    }
  }
  if (authInfo.level !== requiredLevel && requiredLevel = 'strong') {
    const challenge = authSvc.createChallenge();
    res.setHeader(
      'WWW-Authenticate',
      `Bearer realm="wbr", challenge="${challenge}"`
    );
    res.status(401);
    res.send({error: 'strong authentication required'});
    return null;
  }
  return authInfo;
}
 
module.exports.putOnSale = async function putOnSale(req, res, next) {
  const authInfo = await authent(req, res, 'strong');
  if (authInfo === null) {
    return;
  }
  const edId = parseInt(req.swagger.params.editionId.value, 16);
  const rank = parseInt(req.swagger.params.rank.value, 16);
  const salePrice = req.swagger.params.body.value.price;
  const newPrice = await burnSvc.onSale(edId, rank, salePrice, authInfo.id);
  res.send({price: newPrice});
};
