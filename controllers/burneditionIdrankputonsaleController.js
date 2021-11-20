var burnSvc = require('../services/BurnService');
var web3 = require('../utils/web3');

module.exports.putOnSale = async function putOnSale(req, res, next) {
  const editionId = parseInt(req.swagger.params.editionId.value, 16);
  const rank = parseInt(req.swagger.params.rank.value, 16);
  const salePrice = req.swagger.params.body.value.price;
  const newPrice = await burnSvc.onSale(editionId, rank, salePrice);
  res.send({price: newPrice});
};
