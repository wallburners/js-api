const burnSvc = require('../services/BurnService');

module.exports.stopSale = async function stopSale(req, res) {
  const editionId = req.swagger.params.editionId.value;
  const rank = parseInt(req.swagger.params.rank.value, 10);
  const userId = req.authInfo.id;
  await burnSvc.stopSale(editionId, rank, userId);
  res.status(200).send();
};
