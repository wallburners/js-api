'use strict';

const sql = require('../utils/db');
const logger = require('../utils/logger');
const WBUrls = require('../utils/WBUrls');
const NotFoundError = require('../utils/NotFoundError');
const sqlSnippet = require('../services/SQLSnippet');

class CollectorInfo {
  constructor(oneRow) {
    this.id = oneRow.id;
    this.img = WBUrls.collectorImg(oneRow.id);
    this.eth_addr = '0x' + oneRow.eth_addr.toString('hex');
    this.name = oneRow.name;
    this.email = oneRow.email;
    this.description = JSON.parse(oneRow.description);
    this.social = oneRow.social_json ? JSON.parse(oneRow.social_json) : [];
    this.tags = JSON.parse(oneRow.tags);
  }
}

module.exports.getCollectorById = async function getCollectorById(collectorId) {
  const selectCollectorTags = sqlSnippet.tagForCollector;
  const [rows] = await sql.query('SELECT id, eth_addr, name, description, ' +
      ` email, social_json, ${sqlSnippet.tagsForCollector} FROM collector ` +
      'WHERE id = ?',
      [collectorId]);
  if (rows.length === 0) {
    throw new NotFoundError(`No collector for ${collectorId}`);
  }
  if (rows.length > 1) {
    logger.error(`Too many collectors for id ${collectorId})`)
  }
  return new CollectorInfo(rows[0]);
};

module.exports.createCollector = function createCollector(req, res, next) {
  res.send({
    message: 'This is the mockup controller for createCollector'
  });
};

module.exports.updateCollector = function updateCollector(req, res, next) {
  res.send({
    message: 'This is the mockup controller for updateCollector'
  });
};
