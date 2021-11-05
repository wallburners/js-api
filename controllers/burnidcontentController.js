'use strict'

var varburnidcontentController = require('./burnidcontentControllerService');

module.exports.getExclusiveContent = function getExclusiveContent(req, res, next) {
  varburnidcontentController.getExclusiveContent(req.swagger.params, res, next);
};