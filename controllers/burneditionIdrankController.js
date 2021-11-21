const burnSvc = require('../services/BurnService');
const NotFoundError = require('../utils/NotFoundError');
const logger = require('../utils/logger');

module.exports.getBurnInfo = async function getBurnInfo(req, res, next) {
  const edId = parseInt(req.swagger.params.editionId.value.substring(2), 16);
  const rank = parseInt(req.swagger.params.rank.value.substring(2), 16);
  try {
    const burn = await burnSvc.getBurnInfo(edId, rank);
    res.send(burn);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send(`No burn for ${edId}/${rank}`);
    } else {
      throw err;
    }
  }
};
