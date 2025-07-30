import bcrypt from 'bcrypt';

import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import mail from '../utils/mail.js';
import LN from '../utils/LanguageNegotiator.js';
import NotFoundError from '../utils/NotFoundError.js';
import DuplicateError from '../utils/DuplicateError.js';
import cipher from '../utils/cipher.js';

import { getConfig } from '../resources/brand-config.js';

import config from '../config.js';

import imgSvc from './ImgService.js';
import idSvc from './IDService.js';
import socialJsonSvc from './SocialJsonService.js';
import burnSvc from './BurnService.js';
import sqlSnippet from './SQLSnippet.js';
import contractSvc from './ContractService.js';

const CHECKMAIL = {
  secret: Buffer.from(config.checkmail.secret_b64, 'base64'),
  validityMS: 15 * 60 * 1000, // 15 minutes
};
const ATTACH_WALLET = {
  secret: Buffer.from(config.attach_wallet.secret_b64, 'base64'),
  validityMS: 5 * 60 * 1000, // 5 minutes
};
const LOST_PASSWORD = {
  secret: Buffer.from(config.lost_password.secret_b64, 'base64'),
  validityMS: 15 * 60 * 1000, // 15 minutes
};

class InvalidTokenError extends Error {}

class InvalidAttachSignatureError extends Error {}

class WalletAttachedError extends Error {
  constructor(collectorId, ethAddr) {
    super(`Collector ${collectorId} has address ${ethAddr} already set.`);
  }
}

class CollectorInfo {
  constructor(oneRow) {
    this.id = oneRow.id;
    this.dns = oneRow.dns;
    this.img = imgSvc.collectorImg(oneRow.id, oneRow.dns);
    if (oneRow.eth_addr) {
      this.ethAddr = `0x${oneRow.eth_addr.toString('hex')}`;
    }
    this.haspassword = oneRow.password !== null;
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
      this.tags = JSON.parse(oneRow.tags).map((o) => o.t);
    }
  }
}

const SELECT_FIELDS = `SELECT id, eth_addr, name, description, email,
                              email_valid, password, language, social_json, dns,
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

async function getCollectorByWalletAndDomain(ethAddr, dns) {
  const [rows] = await sql.query(
    `${SELECT_FIELDS} FROM collector WHERE eth_addr = ${ethAddr} AND dns = ?`,
    [dns],
  );
  if (rows.length === 0) {
    const msg = `No collector found for ${ethAddr}/${dns}`;
    logger.debug(msg);
    throw new NotFoundError(msg);
  }
  if (rows.length > 1) {
    logger.error(`Too many collectors for ${ethAddr}/${dns}. Using first one.`);
  }
  return new CollectorInfo(rows[0]);
}

async function validateEmail(token) {
  const decrypted = cipher.decrypt(token, CHECKMAIL.secret);
  const [genTimeStr, collId, ...emailArr] = decrypted.split('-');
  const genTime = parseInt(genTimeStr, 10);
  const email = emailArr.join('');
  if (Number.isNaN(genTime)) {
    return;
  }
  const now = Date.now();
  if (now - genTime > CHECKMAIL.validityMS) {
    return;
  }
  //  Same email for other account or different email on account
  // would not update anything
  logger.debug(`Validating email for ${collId}/${email}`);
  const [res] = await sql.query(
    'UPDATE collector SET email_valid=1 WHERE id=? AND email=?',
    [collId, email],
  );
  sql.checkUpdateResult(res, `set email valid for ${collId}/${email}`);
}

async function sendValidationEmail(collInfo) {
  const tkn = cipher.crypt(
    [Date.now(), collInfo.id, collInfo.email].join('-'),
    CHECKMAIL.secret,
  );
  const link = `https://${collInfo.dns}/checkmail/${tkn}`;
  const mailCustomer = new LN(
    collInfo.language,
    collInfo.dns,
  ).bestForKey('verifemail');
  mail.send({
    from: getConfig(collInfo.dns, 'mailfrom'),
    to: collInfo.email,
    subject: mailCustomer.subject,
    html: mailCustomer.html(collInfo, link),
  });
}

async function createCollector(createParam) {
  const newId = await idSvc.getId('collector');
  const defaultName = createParam.ethAddr ?? createParam.email.split('@')[0];
  const name = createParam.name ?? defaultName;
  let dbPassword = null;
  if (createParam.password) {
    dbPassword = await bcrypt.hash(createParam.password, 12);
  }
  try {
    const [res] = await sql.query(
      `INSERT INTO collector (id, dns, eth_addr, name, description, email,
                              password)
          VALUES (?, ?, ${createParam.ethAddr ?? 'null'}, ?, ?, ?, ?)`,
      [
        newId, createParam.dns, name, JSON.stringify(createParam.description),
        createParam.email, dbPassword,
      ],
    );
    sql.checkInsertNoDupResult(
      res,
      `insert collector ${newId} - ${JSON.stringify(createParam)}`,
    );
  } catch (err) {
    if (err.message.startsWith('Duplicate entry')) {
      if (err.message.match(/'unique_email'/)) {
        throw new DuplicateError(
          `Email ${createParam.email} already in use at ${createParam.dns}.`,
        );
      } else if (err.message.match(/'collector_eth_addr_dns'/)) {
        throw new DuplicateError(
          `Address ${createParam.ethAddr} already in use at ${createParam.dns}`,
        );
      }
    }
    throw err;
  }
  //  Do something else before interacting with existiong collector in DB
  // in case of DB load-balancing
  await imgSvc.buildDefaultCollectorImg(
    newId,
    createParam.ethAddr,
    createParam.dns,
  );
  const pendingOwnershipP = burnSvc.applyPendingOwnership(newId);
  const newCollectorInfo = await getCollectorById(newId);
  await sendValidationEmail(newCollectorInfo);
  await pendingOwnershipP;
  return newCollectorInfo;
}

async function checkPasswordAndGetId(dns, email, password) {
  const [rows] = await sql.query(
    'SELECT id, password FROM collector WHERE dns=? AND email=?',
    [dns, email],
  );
  if (rows.length === 0) {
    throw new NotFoundError(`No collector for ${dns}/${email}`);
  }
  //  Timing attacks should have a hard time with this.
  const [id, ok] = await Promise.all([
    rows[0].id,
    rows[0].password && bcrypt.compare(password, rows[0].password),
    new Promise((res) => { setTimeout(res, 1000); }),
  ]);
  if (!ok) {
    throw new NotFoundError(`No collector for ${dns}/${email}`);
  }
  return id;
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
  let emailChanged = false;
  if (param.email) {
    const [[{ email: currentEmail }]] = await sql.query(
      'SELECT email FROM collector WHERE id=?',
      [id],
    );
    if (param.email !== currentEmail) {
      querySet.push(' email=?');
      queryParam.push(param.email);
      querySet.push(' email_valid=?');
      queryParam.push(0);
      emailChanged = true;
    }
  }
  if (param.password) {
    querySet.push(' password=?');
    queryParam.push(await bcrypt.hash(param.password, 12));
  }
  const query = `UPDATE collector SET ${querySet.join(',')} WHERE id=?`;
  queryParam.push(id);
  logger.debug(`Run ${query} with ${queryParam}`);
  try {
    const [res] = await sql.query(query, queryParam);
    sql.checkUpdateResult(
      res,
      `set collector ${id} with ${querySet.join(',')}/${queryParam.join(',')}`,
    );
  } catch (err) {
    if (err.message.match(/^Duplicate entry.*'unique_email'/)) {
      throw new DuplicateError(`Email ${param.email} already in use.`);
    }
    throw err;
  }
  const collectorInfo = await getCollectorById(id);
  if (emailChanged) {
    sendValidationEmail(collectorInfo);
  }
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

async function setSocialMedia(collectorId, media, profile) {
  await socialJsonSvc.setCollectorSocial(collectorId, media, profile);
  return getCollectorById(collectorId);
}

async function removeSocialMedia(collectorId, media) {
  await socialJsonSvc.removeCollectorSocial(collectorId, media, null);
  return getCollectorById(collectorId);
}

/**
 *  @return a challenge for this user to attach a wallet to his/her account.
 */
async function createAttachWalletChallenge(collectorId, ln) {
  const { ethAddr } = await getCollectorById(collectorId);
  if (ethAddr) {
    throw new WalletAttachedError(collectorId, ethAddr);
  }
  const genTime = Date.now();
  const encrypted = cipher.crypt(
    [genTime, collectorId].join('-'),
    ATTACH_WALLET.secret,
  );
  const pleaseAttach = ln.bestForKey('attachwallet');
  const challenge = `${pleaseAttach} ${encrypted}`;
  logger.debug(`Create attach wallet challenge: ${challenge}`);
  return challenge;
}

async function attachWallet(collectorId, challenge, signature) {
  logger.debug(`Attach wallet. Challenge: ${challenge}, sig: ${signature}`);
  const startEncrypted = challenge.lastIndexOf(' ');
  let genTime;
  let signedCollectorId;
  try {
    const clear = cipher.decrypt(
      challenge.slice(startEncrypted + 1),
      ATTACH_WALLET.secret,
    );
    [genTime, signedCollectorId] = clear.split('-');
  } catch (err) {
    logger.error(err.stack);
    throw new InvalidAttachSignatureError(err.message);
  }
  const now = Date.now();
  if (now - genTime > ATTACH_WALLET.validityMS) {
    logger.error(`Attach wallet challenge at ${genTime} expired.`);
    throw new InvalidAttachSignatureError('Attach wallet challenge expired');
  }
  if (now < genTime) {
    logger.error('Attach wallet challenge in the future.');
    throw new InvalidAttachSignatureError('Attach wallet challeng invalid');
  }
  if (signedCollectorId !== collectorId.toString()) {
    const msg = `Attach wallet for ${signedCollectorId} used by ${collectorId}`;
    logger.error(msg);
    throw new InvalidAttachSignatureError(msg);
  }
  let account;
  const collector = await getCollectorById(collectorId);
  try {
    const c = await contractSvc.getContractByDns(collector.dns);
    const contract = await c.smartContract();
    account = contract.recover(challenge, signature);
  } catch (err) {
    logger.error(err.stack);
    throw new InvalidAttachSignatureError(err.message);
  }
  logger.debug(`account from attach wallet signature : ${account}`);
  try {
    const [res] = await sql.query(
      `UPDATE collector SET eth_addr=${account} WHERE id=?`,
      [collectorId],
    );
    sql.checkUpdateResult(res, `set eth_addr ${account} for ${collectorId}`);
  } catch (err) {
    if (err.message.match(/^Duplicate entry.*'collector_eth_addr_dns'/)) {
      throw new DuplicateError(`Address ${account} already in use.`);
    }
    throw err;
  }
  const [newCollectorInfo] = await Promise.all([
    getCollectorById(collectorId),
    burnSvc.applyPendingOwnership(collectorId),
  ]);
  return newCollectorInfo;
}

async function attachWalletWithLogin(ethAddr, dns, email, password) {
  const collectorId = await checkPasswordAndGetId(dns, email, password);
  const collInfo = await getCollectorById(collectorId);
  if (collInfo.ethAddr) {
    throw new WalletAttachedError(collectorId, collInfo.ethAddr);
  }
  try {
    const [res] = await sql.query(
      `UPDATE collector SET eth_addr=${ethAddr} WHERE id=?`,
      [collectorId],
    );
    sql.checkUpdateResult(res, `set eth_addr ${ethAddr} for ${collectorId}`);
  } catch (err) {
    if (err.message.match(/^Duplicate entry.*'collector_eth_addr_dns'/)) {
      throw new DuplicateError(`Address ${ethAddr} already in use.`);
    }
    throw err;
  }
  collInfo.ethAddr = ethAddr;
  await burnSvc.applyPendingOwnership(collectorId);
  return collInfo;
}

async function sendLostPasswordEmail(email, dns) {
  const [rows] = await sql.query(
    `SELECT id, name, email, language
     FROM collector
     WHERE email=? AND dns=? AND email_valid=1`,
    [email, dns],
  );
  if (rows.length === 0) {
    throw new NotFoundError(
      `No collector for ${dns} with valid email ${email}`,
    );
  }
  const genTime = Date.now();
  const token = cipher.crypt(
    [genTime, rows[0].id].join('-'),
    LOST_PASSWORD.secret,
  );
  logger.debug(`Lost password token: ${token}`);
  const message = new LN(rows[0].language, dns).bestForKey('lostpassword');
  mail.send({
    from: getConfig(dns, 'mailfrom'),
    to: email,
    subject: message.subject,
    html: message.html(rows[0].name, email, dns, token),
  });
}

async function resetPassword(token, password) {
  let decrypted;
  try {
    decrypted = cipher.decrypt(token, LOST_PASSWORD.secret);
  } catch (err) {
    logger.error(err);
    throw new InvalidTokenError(err.message);
  }
  const [genTimeStr, collId] = decrypted.split('-');
  const genTime = parseInt(genTimeStr, 10);
  if (Number.isNaN(genTime)) {
    throw new InvalidTokenError('Reset password token was tampered with');
  }
  const now = Date.now();
  if (now - genTime > LOST_PASSWORD.validityMS) {
    throw new InvalidTokenError('Reset password token expired');
  }
  const collInfo = await updateCollector(collId, { password });
  return collInfo;
}

export default {
  InvalidTokenError,
  InvalidAttachSignatureError,
  WalletAttachedError,
  getCollectorById,
  getCollectorByWalletAndDomain,
  createCollector,
  updateCollector,
  setLanguage,
  validateEmail,
  sendValidationEmail,
  setSocialMedia,
  removeSocialMedia,
  checkPasswordAndGetId,
  createAttachWalletChallenge,
  attachWallet,
  attachWalletWithLogin,
  sendLostPasswordEmail,
  resetPassword,
};
