'use strict';

let burnService = require('../services/BurnService');

module.exports.changeShowOwner = function changeShowOwner(req, res, next) {
  req.send(burnService.getBurnInfo(req.swagger.params.id.value));
};
