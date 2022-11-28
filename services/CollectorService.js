import crypto from 'crypto';
import bcrypt from 'bcrypt';

import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import mail from '../utils/mail.js';
import LN from '../utils/LanguageNegotiator.js';
import NotFoundError from '../utils/NotFoundError.js';
import DuplicateError from '../utils/DuplicateError.js';
import cipher from '../utils/cipher.js';
import web3 from '../utils/web3.js';

import config from '../config.js';

import imgSvc from './ImgService.js';
import idSvc from './IDService.js';
import socialJsonSvc from './SocialJsonService.js';
import burnSvc from './BurnService.js';
import sqlSnippet from './SQLSnippet.js';

const ALGORITHM = 'aes-256-ctr';
const CHECKMAIL_SECRET = Buffer.from(config.checkmail.secret_b64, 'base64');
const LINK_VALIDITY_MS = 15 * 60 * 1000; // 15 minutes
const ATTACH_WALLET_SECRET = Buffer.from(
  config.attach_wallet.secret_b64,
  'base64',
);
const ATTACH_WALLET_VALIDITY_MS = 5 * 60 * 1000; // 5 minutes

class InvalidAttachSignatureError extends Error {}

class WalletAttachedError extends Error {}

class CollectorInfo {
  constructor(oneRow) {
    this.id = oneRow.id;
    this.dns = oneRow.dns;
    this.img = imgSvc.collectorImg(oneRow.id);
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
  const ciph = crypto.createCipheriv(ALGORITHM, CHECKMAIL_SECRET, iv);
  const message = `${Date.now()}-${collInfo.id}-${collInfo.email}`;
  const encrypted = Buffer.concat(
    [ciph.update(message, 'utf8'), ciph.final()],
  );
  const tkn = `${iv.toString('base64url')}.${encrypted.toString('base64url')}`;
  const link = `${config.rootURL}/checkmail/${tkn}`;
  const mailCustomer = new LN(
    collInfo.language,
    collInfo.dns,
  ).bestForKey('verifemail');
  mail.send({
    from: mail.SUPPORT_EMAIL,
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
        throw new DuplicateError(`Email ${createParam.email} already in use.`);
      } else if (err.message.match(/'collector_eth_addr_dns'/)) {
        throw new DuplicateError(
          `Address ${createParam.ethAddr} already in use.`,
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
  await validationEmail(newCollectorInfo);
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
    bcrypt.compare(password, rows[0].password),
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
  if (param.email) {
    querySet.push(' email=?');
    queryParam.push(param.email);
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
    throw new WalletAttachedError(
      `Collector ${collectorId} has address ${ethAddr} already set.`,
    );
  }
  const genTime = Date.now();
  const encrypted = cipher.crypt(
    [genTime, collectorId].join('-'),
    ATTACH_WALLET_SECRET,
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
      ATTACH_WALLET_SECRET,
    );
    [genTime, signedCollectorId] = clear.split('-');
  } catch (err) {
    logger.error(err.stack);
    throw new InvalidAttachSignatureError(err.message);
  }
  const now = Date.now();
  if (now - genTime > ATTACH_WALLET_VALIDITY_MS) {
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
  try {
    account = web3.eth.accounts.recover(challenge, signature);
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

export default {
  InvalidAttachSignatureError,
  WalletAttachedError,
  getCollectorById,
  getCollectorByWalletAndDomain,
  createCollector,
  updateCollector,
  setLanguage,
  validateEmail,
  setSocialMedia,
  removeSocialMedia,
  checkPasswordAndGetId,
  createAttachWalletChallenge,
  attachWallet,
};
