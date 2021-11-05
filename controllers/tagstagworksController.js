'use strict'

var vartagstagworksController = require('./tagstagworksControllerService');

module.exports.findWorkByTag = function findWorkByTag(req, res, next) {
  vartagstagworksController.findWorkByTag(req.swagger.params, res, next);
};