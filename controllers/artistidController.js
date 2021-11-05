'use strict'

var varartistidController = require('./artistidControllerService');

module.exports.getArtistById = function getArtistById(req, res, next) {
  varartistidController.getArtistById(req.swagger.params, res, next);
};