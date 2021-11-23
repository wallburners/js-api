const burnSvc = require('../services/BurnService');

module.exports.putOnSale = async function putOnSale(req, res) {
  const edId = req.swagger.params.editionId.value;
  const rank = parseInt(req.swagger.params.rank.value, 10);
  const { price } = req.swagger.params.body.value;
  const userId = req.authInfo.id;
  const newPrice = await burnSvc.onSale(edId, rank, price, userId);
  res.send({ price: newPrice });
};
