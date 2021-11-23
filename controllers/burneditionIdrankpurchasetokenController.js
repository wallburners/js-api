const buySvc = require('../services/BuyService');

module.exports.purchaseToken = async function purchaseToken(req, res) {
  if (req.authInfo && req.authInfo.id === undefined) {
    res.status(403).send({ message: 'No user for this wallet' });
  } else {
    const edId = req.swagger.params.editionId.value;
    const rank = parseInt(req.swagger.params.rank.value, 10);
    const token = await buySvc.purchaseToken(edId, rank);
    res.send(token);
  }
};
