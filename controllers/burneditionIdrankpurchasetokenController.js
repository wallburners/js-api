const buySvc = require('../services/BuyService');

module.exports.purchaseToken = async function purchaseToken(req, res, next) {
  if (req.authInfo && req.authInfo.id === undefined) {
    res.status(403);
    res.send({"message": "No user for this wallet"});
    next();
  } else {
    const edId = parseInt(req.swagger.params.editionId.value.substring(2), 16);
    const rank = parseInt(req.swagger.params.rank.value.substring(2), 16);
    const purchaseToken = await buySvc.purchaseToken(edId, rank);
    res.send(purchaseToken);
  }
};
