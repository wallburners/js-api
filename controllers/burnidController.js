'use strict';

const burnSvc = require('../services/BurnService');
const NotFoundError = require('../utils/NotFoundError');

module.exports.getBurnInfo = async function getBurnInfo(req, res, next) {
  try {
    const burn = await burnSvc.getBurnInfo(req.swagger.params.id.value);
    res.send(burn);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send('No burn for ' + req.swagger.params.id.value);
    } else {
      res.status(500).send(err);
    }
  }
};
