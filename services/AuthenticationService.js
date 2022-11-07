import crypto from 'crypto';

import config from '../config.js';

import logger from '../utils/logger.js';
import web3 from '../utils/web3.js';
import cipher from '../utils/cipher.js';

import NotFoundError from '../utils/NotFoundError.js';

import collectorSvc from './CollectorService.js';

const ALGORITHM = 'aes-256-ctr';
const AUTH_SECRET = Buffer.from(config.auth.secret_b64, 'base64');
const WEAK_DELAY_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const STRONG_DELAY_MS = 20 * 60 * 1000; // 20 Minutes

/**
 * Authorization header is Invalid
 */
class InvalidHeaderError extends Error {}
/**
 * Authorization header is too old
 */
class ExpiredHeaderError extends Error {}

function getLevel(genTime) {
  const now = Date.now();
  if (now - genTime < STRONG_DELAY_MS) {
    return 'strong';
  }
  if (now - genTime < WEAK_DELAY_MS) {
    return 'weak';
  }
  throw new ExpiredHeaderError();
}

async function getWalletAuthentication(authHeader, lang, dns, realm) {
  const startSignature = authHeader.lastIndexOf('.');
  const sign = authHeader.slice(startSignature + 1);
  const startB64encrypted = authHeader.lastIndexOf('.', startSignature - 1);
  const b64encrypted = authHeader.slice(startB64encrypted + 1, startSignature);
  const startB64iv = authHeader.lastIndexOf(' ', startB64encrypted);
  const b64iv = authHeader.slice(startB64iv + 1, startB64encrypted);
  const challenge = authHeader.slice(11, startSignature);
  logger.debug(
    `Parsed auth hdr: ${realm}/${b64iv}/${b64encrypted}/${challenge}/${sign}`,
  );
  const iv = Buffer.from(b64iv, 'base64');
  const encrypted = Buffer.from(b64encrypted, 'base64');
  const decipher = crypto.createDecipheriv(ALGORITHM, AUTH_SECRET, iv);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]).toString('utf8');
  const genTime = parseInt(decrypted, 10);
  if (Number.isNaN(genTime)) {
    throw new InvalidHeaderError();
  }
  const level = getLevel(genTime);
  const signingAccount = web3.eth.accounts.recover(challenge, sign);
  logger.debug(`authentication challenge signed by: ${signingAccount}`);
  try {
    const coll = await collectorSvc.getCollectorByWalletAndDomain(
      signingAccount,
      dns,
    );
    logger.debug(`Found collector ${coll.id} for ${signingAccount}`);
    if (lang !== coll.language) {
      logger.debug(`Updating language for collector ${coll.id} to ${lang}`);
      await collectorSvc.setLanguage(coll.id, lang);
    }
    return { address: signingAccount, id: coll.id, level };
  } catch (err) {
    if (err instanceof NotFoundError) {
      return { address: signingAccount, level };
    }
    throw err;
  }
}

async function getLoginPwdAuthentication(authHeader) {
  const encrypted = authHeader.slice(11);
  let clear;
  try {
    clear = cipher.decrypt(encrypted, AUTH_SECRET);
  } catch (err) {
    logger.error(`Problem decrypting header ${authHeader}: ${err.stack}`);
    throw new InvalidHeaderError();
  }
  const [genTime, id] = clear.split('-').map((i) => parseInt(i, 10));
  const level = getLevel(genTime);
  const res = { level, id };
  const coll = await collectorSvc.getCollectorById(id);
  if (coll.ethAddr) {
    res.address = res.ethAddr;
  }
  return res;
}

async function loginWithPassword(dns, email, password) {
  const id = await collectorSvc.checkPasswordAndGetId(dns, email, password);
  const genTime = Date.now();
  const encrypted = cipher.crypt([genTime, id].join('-'), AUTH_SECRET);
  return { collectorId: id, header: `Bearer wbs.${encrypted}` };
}

/**
 * @params {string} authorization header with Bearer start.
 * @returns {object} authorization level (weak or strong),
 *                address of collector and id (if user in DB)
 * @throws {InvalidHeaderError, ExpiredHeaderError}
 */
async function getAuthentication(authHeader, lang, dns) {
  logger.debug(`Analyzing auth header: ${authHeader}`);
  if (!(authHeader && authHeader.startsWith('Bearer '))) {
    throw new InvalidHeaderError();
  }
  const realm = authHeader.slice(7, 10);
  if (realm === 'wbr') {
    return getWalletAuthentication(authHeader, lang, dns, realm);
  }
  if (realm === 'wbs') {
    return getLoginPwdAuthentication(authHeader, lang, dns, realm);
  }
  throw new InvalidHeaderError();
}

/**
 * @returns {string} base64 encoded string of the form iv.challenge to send
 *           as challenge.
 */
function createChallenge(ln) {
  const iv = crypto.randomBytes(16);
  const ciph = crypto.createCipheriv(ALGORITHM, AUTH_SECRET, iv);
  const message = Date.now().toString();
  const encrypted = Buffer.concat(
    [ciph.update(message, 'utf8'), ciph.final()],
  );
  const unique = `${iv.toString('base64')}.${encrypted.toString('base64')}`;
  const pleaseConnect = ln.bestForKey('connect');
  const res = `${pleaseConnect} ${unique}`;
  logger.debug(`created challenge: ${res}`);
  return res;
}

export default {
  InvalidHeaderError,
  ExpiredHeaderError,
  getAuthentication,
  createChallenge,
  loginWithPassword,
};
