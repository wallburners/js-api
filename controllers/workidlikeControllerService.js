'use strict'

module.exports.likeWork = function likeWork(req, res, next) {
  res.send({
    message: 'This is the mockup controller for likeWork'
  });
};

module.exports.unlikeWork = function unlikeWork(req, res, next) {
  res.send({
    message: 'This is the mockup controller for unlikeWork'
  });
};