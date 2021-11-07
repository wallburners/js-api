'use strict'

var vareditionidvisibleController = require('./editionidvisibleControllerService');

module.exports.changeEditionVisibility = function changeEditionVisibility(req, res, next) {
  vareditionidvisibleController.changeEditionVisibility(req.swagger.params, res, next);
};