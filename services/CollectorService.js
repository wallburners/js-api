const sql = require('../utils/db');
const logger = require('../utils/logger');
const NotFoundError = require('../utils/NotFoundError');
const TechnicalError = require('../utils/TechnicalError');
const assetSvc = require('./AssetService');
const sqlSnippet = require('./SQLSnippet');

class CollectorInfo {
  constructor(oneRow) {
    this.id = oneRow.id;
    this.img = assetSvc.collectorImg(oneRow.id);
    this.eth_addr = `0x${oneRow.eth_addr.toString('hex')}`;
    this.name = oneRow.name;
    this.email = oneRow.email;
    this.description = JSON.parse(oneRow.description);
    this.social = oneRow.social_json ? JSON.parse(oneRow.social_json) : [];
    if (oneRow.tags === null) {
      this.tags = [];
    } else {
      this.tags = JSON.parse(oneRow.tags);
    }
  }
}

async function getCollectorById(collectorId) {
  const [rows] = await sql.query(
    `SELECT id, eth_addr, name, description, email, social_json,
            ( ${sqlSnippet.tagsForCollector} ) tags
     FROM collector
     WHERE id = ?`,
    [collectorId],
  );
  if (rows.length === 0) {
    throw new NotFoundError(`No collector for ${collectorId}`);
  }
  if (rows.length > 1) {
    logger.error(`Too many collectors for id ${collectorId})`);
  }
  return new CollectorInfo(rows[0]);
}
module.exports.getCollectorById = getCollectorById;

module.exports.createCollector = async function createCollector(createParam) {
  const [rows] = await sql.query(
    'SELECT IFNULL(MAX(id), 0) + 1 id FROM collector',
  );
  const newId = rows[0].id;
  const [res] = await sql.query(
    `INSERT INTO collector (id, eth_addr, name, description, email)
        VALUES (?, ${createParam.eth_addr}, ?, ?, ?)`,
    [
      newId, createParam.name, JSON.stringify(createParam.description),
      createParam.email,
    ],
  );
  if (res.affectedRows !== 1) {
    throw new Error(`Unable to insert collector for ${createParam.eth_addr}`);
  }
  const newCollectorInfo = await getCollectorById(newId);
  return newCollectorInfo;
};

module.exports.updateCollector = async function updateCollector(id, param) {
  const querySet = [];
  const queryParam = [];
  if (param.name) {
    querySet.push(' name=?');
    queryParam.push(param.name);
  }
  if (param.description) {
    querySet.push(' description=?');
    queryParam.push(param.description);
  }
  if (param.email) {
    querySet.push(' email=?');
    queryParam.push(param.email);
  }
  const query = `UPDATE collector SET ${querySet.join(',')} WHERE id=?`;
  queryParam.push(id);
  logger.debug(query);
  const [res] = await sql.query(query, queryParam);
  if (res.affectedRows !== 1) {
    throw new TechnicalError(`Did not update exactly one row : ${res}`);
  }
  const collectorInfo = await getCollectorById(id);
  return collectorInfo;
};
