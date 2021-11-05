'use strict'

var varcollectoridsocialmediaController = require('./collectoridsocialmediaControllerService');

module.exports.addSocialMedia = function addSocialMedia(req, res, next) {
  varcollectoridsocialmediaController.addSocialMedia(req.swagger.params, res, next);
};

module.exports.deleteSocialMedia = function deleteSocialMedia(req, res, next) {
  varcollectoridsocialmediaController.deleteSocialMedia(req.swagger.params, res, next);
};