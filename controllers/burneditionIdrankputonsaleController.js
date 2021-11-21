var burnSvc = require('../services/BurnService');
var web3 = require('../utils/web3');
var logger = require('../utils/logger');

module.exports.putOnSale = async function putOnSale(req, res, next) {
  const edId = parseInt(req.swagger.params.editionId.value, 16);
  const rank = parseInt(req.swagger.params.rank.value, 16);
  const salePrice = req.swagger.params.body.value.price;
  const userId = req.authInfo.id;
  const newPrice = await burnSvc.onSale(edId, rank, salePrice, userId);
  res.send({price: newPrice});
};
