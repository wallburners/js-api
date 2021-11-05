'use strict'

var vargallerygalleryIdworksController = require('./gallerygalleryIdworksControllerService');

module.exports.findWorkByGallery = function findWorkByGallery(req, res, next) {
  vargallerygalleryIdworksController.findWorkByGallery(req.swagger.params, res, next);
};