'use strict'

var varhomeController = require('./homeControllerService');

module.exports.getHome = function getHome(req, res, next) {
  varhomeController.getHome(req.swagger.params, res, next);
};