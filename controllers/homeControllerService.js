'use strict'

module.exports.getHome = function getHome(req, res, next) {
  res.send({
    message: 'This is the mockup controller for getHome'
  });
};