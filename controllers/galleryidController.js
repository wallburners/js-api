'use strict'

var vargalleryidController = require('./galleryidControllerService');

module.exports.getGalleryById = function getGalleryById(req, res, next) {
  vargalleryidController.getGalleryById(req.swagger.params, res, next);
};