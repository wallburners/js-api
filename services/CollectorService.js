import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';
import TechnicalError from '../utils/TechnicalError.js';
import assetSvc from './AssetService.js';
import idSvc from './IDService.js';
import sqlSnippet from './SQLSnippet.js';

class CollectorInfo {
  constructor(oneRow) {
    this.id = oneRow.id;
    this.img = assetSvc.collectorImg(oneRow.id);
    this.ethAddr = `0x${oneRow.eth_addr.toString('hex')}`;
    this.name = oneRow.name;
    this.email = oneRow.email;
    this.language = oneRow.language;
    this.emailvalid = (oneRow.email_valid === 1);
    this.description = JSON.parse(oneRow.description);
    this.social = oneRow.social_json ? JSON.parse(oneRow.social_json) : {};
    if (oneRow.tags === null) {
      this.tags = [];
    } else {
      this.tags = JSON.parse(oneRow.tags);
    }
  }
}

const SELECT_FIELDS = `SELECT id, eth_addr, name, description, email,
                              email_valid, language, social_json,
                              ( ${sqlSnippet.tagsForCollector} ) tags`;
async function getCollectorById(collectorId) {
  const [rows] = await sql.query(
    `${SELECT_FIELDS} FROM collector WHERE id = ?`,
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

async function getCollectorByWallet(ethAddr) {
  const [rows] = await sql.query(
    `${SELECT_FIELDS} FROM collector WHERE eth_addr = ${ethAddr}`,
  );
  if (rows.length === 0) {
    const msg = `No collector found for ${ethAddr}`;
    logger.debug(msg);
    throw new NotFoundError(msg);
  }
  if (rows.length > 1) {
    logger.error(`Too many collectors for ${ethAddr}. Using first one.`);
  }
  return new CollectorInfo(rows[0]);
}

async function createCollector(createParam) {
  const newId = await idSvc.getId('collector');
  const [res] = await sql.query(
    `INSERT INTO collector (id, eth_addr, name, description, email)
        VALUES (?, ${createParam.ethAddr}, ?, ?, ?)`,
    [
      newId, createParam.name, JSON.stringify(createParam.description),
      createParam.email,
    ],
  );
  if (res.affectedRows !== 1) {
    throw new TechnicalError(
      `Unable to insert collector for ${createParam.ethAddr}`,
    );
  }
  const newCollectorInfo = await getCollectorById(newId);
  return newCollectorInfo;
}

async function updateCollector(id, param) {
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
}

async function setLanguage(id, language) {
  const [res] = await sql.query(
    'UPDATE collector SET language=? WHERE id=?',
    [language, id],
  );
  if (res.affectedRows !== 1 || res.changedRows !== 1) {
    logger.warn(`Did not set one language: ${JSON.stringify(res)}`);
  }
}

async function updateSocialJson(collectorId, media, profile) {
  const [rows] = await sql.query(
    'SELECT social_json FROM collector WHERE id=?',
    [collectorId],
  );
  if (rows.length === 0) {
    throw new NotFoundError(`No collector for id ${collectorId}`);
  }
  if (rows.length !== 1) {
    logger.error(`Too many social_json for collector ${collectorId}`);
  }
  const sjf = rows[0].social_json;
  const social = sjf === null ? {} : JSON.parse(sjf);
  if (profile === null) {
    delete social[media];
  } else {
    social[media] = profile;
  }
  const updQuery = 'UPDATE collector SET social_json=? WHERE id=?';
  const [res] = await sql.query(
    updQuery,
    [JSON.stringify(social), collectorId],
  );
  if (res.affectedRows !== 1 || res.changedRows !== 1) {
    logger.warn(`Unexpected res ${res.affectedRows}/${res.changedRows} for ${updQuery} with ${JSON.stringify(social)}, ${collectorId}`);
  }
  return getCollectorById(collectorId);
}

async function setSocialMedia(collectorId, media, profile) {
  return updateSocialJson(collectorId, media, profile);
}

async function removeSocialMedia(collectorId, media) {
  return updateSocialJson(collectorId, media, null);
}

export default {
  getCollectorById,
  getCollectorByWallet,
  createCollector,
  updateCollector,
  setLanguage,
  setSocialMedia,
  removeSocialMedia,
};
