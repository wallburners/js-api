'use strict'

var varworkidlikeController = require('./workidlikeControllerService');

module.exports.likeWork = function likeWork(req, res, next) {
  varworkidlikeController.likeWork(req.swagger.params, res, next);
};

module.exports.unlikeWork = function unlikeWork(req, res, next) {
  varworkidlikeController.unlikeWork(req.swagger.params, res, next);
};