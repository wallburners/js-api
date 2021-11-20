const burnSvc = require('../services/BurnService');

module.exports.stopSale = async function stopSale(req, res, next) {
  const editionId = parseInt(req.swagger.params.editionId.value, 16);
  const rank = parseInt(req.swagger.params.rank.value, 16);
  await burnSvc.stopSale(editionId, rank);
};
