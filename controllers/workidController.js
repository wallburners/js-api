'use strict'

var varworkidController = require('./workidControllerService');

module.exports.getWOAById = function getWOAById(req, res, next) {
  varworkidController.getWOAById(req.swagger.params, res, next);
};