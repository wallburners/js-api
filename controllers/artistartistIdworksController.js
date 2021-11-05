'use strict'

var varartistartistIdworksController = require('./artistartistIdworksControllerService');

module.exports.findWorkByArtist = function findWorkByArtist(req, res, next) {
  varartistartistIdworksController.findWorkByArtist(req.swagger.params, res, next);
};