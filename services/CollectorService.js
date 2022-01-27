import crypto from 'crypto';

import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import mail from '../utils/mail.js';
import LN from '../utils/LanguageNegotiator.js';
import NotFoundError from '../utils/NotFoundError.js';

import config from '../config.js';

import assetSvc from './AssetService.js';
import idSvc from './IDService.js';
import sqlSnippet from './SQLSnippet.js';

const ALGORITHM = 'aes-256-ctr';
const CHECKMAIL_SECRET = Buffer.from(config.checkmail.secret_b64, 'base64');
const LINK_VALIDITY_MS = 15 * 60 * 1000; // 15 minutes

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
    this.workscount = parseInt(oneRow.works_count, 10);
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
async function getCollectorById(collectorId, selfView = false) {
  const worksCountSQL = selfView
    ? `( SELECT COUNT(DISTINCT artwork_id)
         FROM burn, edition
         WHERE burn.owner_id=collector.id
         AND burn.edition_id=edition.id ) works_count`
    : `( SELECT COUNT(DISTINCT artwork_id)
         FROM burn, edition
         WHERE burn.owner_id=collector.id
         AND show_owner = 1
         AND burn.edition_id=edition.id ) works_count`;
  const [rows] = await sql.query(
    `${SELECT_FIELDS}, ${worksCountSQL} FROM collector WHERE id = ?`,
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

async function validateEmail(token) {
  const [b64iv, b64encrypted] = token.split('.');
  const iv = Buffer.from(b64iv, 'base64url');
  const encrypted = Buffer.from(b64encrypted, 'base64url');
  const decipher = crypto.createDecipheriv(ALGORITHM, CHECKMAIL_SECRET, iv);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]).toString('utf8');
  const [genTimeStr, collId, ...emailArr] = decrypted.split('-');
  const genTime = parseInt(genTimeStr, 10);
  const email = emailArr.join('');
  if (Number.isNaN(genTime)) {
    return;
  }
  const now = Date.now();
  if (now - genTime > LINK_VALIDITY_MS) {
    return;
  }
  //  Same email for other account or different email on account
  // would not update anyuthing
  logger.debug(`Validating email for ${collId}/${email}`);
  const [res] = await sql.query(
    'UPDATE collector SET email_valid=1 WHERE id=? AND email=?',
    [collId, email],
  );
  sql.checkUpdateResult(res, `set email valid for ${collId}/${email}`);
}

async function validationEmail(collInfo) {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, CHECKMAIL_SECRET, iv);
  const message = `${Date.now()}-${collInfo.id}-${collInfo.email}`;
  const encrypted = Buffer.concat(
    [cipher.update(message, 'utf8'), cipher.final()],
  );
  const tkn = `${iv.toString('base64url')}.${encrypted.toString('base64url')}`;
  const link = `${config.rootURL}/checkmail/${tkn}`;
  const mailCustomer = new LN(collInfo.language).best({
    en: {
      subject: 'Email verification',
      html: `<p>Hello ${collInfo.name},</p>
             <p>We need you to click on this <a href="${link}">link</a> to
             validate the email ${collInfo.email} on your wallburners
             account. This link expires in 15 minutes.</p>
             <p>Best regards,</p>`,
    },
    fr: {
      subject: 'Validation de votre email',
      html: `<p>Bonjour ${collInfo.name},</p>
             <p>Pour valider votre email ${collInfo.email} pour votre
             compte wallburners, merci de cliquer <a href="${link}">ici</a>.
             Ce lien expire dans 15 minutes.
             </p>
             <p>Cordialement,</p>`,
    },
  });
  mail.send({
    from: mail.SUPPORT_EMAIL,
    to: collInfo.email,
    subject: mailCustomer.subject,
    html: mailCustomer.html,
  });
}

async function createCollector(createParam) {
  const newId = await idSvc.getId('collector');
  const name = createParam.name ? createParam.name : createParam.ethAddr;
  const [res] = await sql.query(
    `INSERT INTO collector (id, eth_addr, name, description, email)
        VALUES (?, ${createParam.ethAddr}, ?, ?, ?)`,
    [
      newId, name, JSON.stringify(createParam.description),
      createParam.email,
    ],
  );
  sql.checkInsertNoDupResult(
    res,
    `insert collector ${newId} - ${JSON.stringify(createParam)}`,
  );
  const newCollectorInfo = await getCollectorById(newId);
  const avatarP = assetSvc.buildDefaultCollectorImg(newId, createParam.ethAddr);
  await validationEmail(newCollectorInfo);
  await avatarP;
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
    const oldDescription = (await getCollectorById(id)).description;
    Object.assign(oldDescription, param.description);
    queryParam.push(JSON.stringify(oldDescription));
  }
  if (param.email) {
    querySet.push(' email=?');
    queryParam.push(param.email);
  }
  const query = `UPDATE collector SET ${querySet.join(',')} WHERE id=?`;
  queryParam.push(id);
  logger.debug(`Run ${query} with ${queryParam}`);
  const [res] = await sql.query(query, queryParam);
  sql.checkUpdateResult(
    res,
    `set collector ${id} with ${querySet.join(',')}/${queryParam.join(',')}`,
  );
  const collectorInfo = await getCollectorById(id);
  return collectorInfo;
}

async function setLanguage(id, language) {
  const [res] = await sql.query(
    'UPDATE collector SET language=? WHERE id=?',
    [language, id],
  );
  sql.checkUpdateResult(
    res,
    `set language ${language} for ${id}`,
  );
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
  sql.checkUpdateResult(
    res,
    `set social ${JSON.stringify(social)} for ${collectorId}`,
  );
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
  validateEmail,
  setSocialMedia,
  removeSocialMedia,
};
