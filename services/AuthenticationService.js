'use strict';

const crypto = require('crypto');
const config = require('../config');
const logger = require('../utils/logger');
const sql = require('../utils/db');
const web3 = require('../utils/web3');

const NotFoundError = require('../utils/NotFoundError');

const ALGORITHM = 'aes-256-ctr';
const AUTH_SECRET = Buffer.from(config.auth.secret_b64, 'base64');
const WEAK_DELAY_MS = 30 * 24 * 60 * 60 * 1000; //30 days
const STRONG_DELAY_MS = 20 * 60 * 1000; //20 Minutes

/**
 * Authorization header is Invalid
 */
class InvalidHeader extends Error {};
module.exports.InvalidHeader = InvalidHeader;
/**
 * Authorization header is too old
 */
class ExpiredHeader extends Error {};
module.exports.ExpiredHeader = ExpiredHeader;
/**
 *  A not found error with extra info (
 */
class NoCollectorForWalletError extends NotFoundError {
  constructor(eth_addr) {
    super(`No collector found for address ${eth_addr}`);
    this.eth_addr = eth_addr;
  }
};
module.exports.NoCollectorForWalletError = NoCollectorForWalletError;

/**
 * @params {string} authorization header with Bearer start.
 * @returns {object} authorization level (weak or strong) and id of collector
 * @throws {InvalidHeader, ExpiredHeader, NoCollectorForWalletError}
 */
module.exports.getAuthentication = async function getAuth(authHeader) {
  logger.debug('Analyzing auth header: ' + authHeader);
  if (!(authHeader && authHeader.startsWith('Bearer '))) {
    throw new InvalidHeader();
  }
  const [realm, b64iv, b64encrypted, sign] = authHeader.substr(7).split('.');
  if (realm !== 'wbr') {
    throw new InvalidHeader();
  }
  const iv = Buffer.from(b64iv, 'base64');
  const encrypted = Buffer.from(b64encrypted, 'base64');
  const decipher = crypto.createDecipheriv(ALGORITHM, AUTH_SECRET, iv);
  const decrypted = Buffer.concat([decipher.update(encrypted),
                                   decipher.final()]).toString('utf8');
  console.log('decrypted is : ' + decrypted);
  const genTime = parseInt(decrypted);
  if (isNaN(genTime)) {
    throw new InvalidHeader();
  }
  const now = Date.now();
  let level;
  if (now - genTime < STRONG_DELAY_MS) {
    level = 'strong';
  } else if (now - genTime < WEAK_DELAY_MS) {
    level = 'weak';
  } else {
    throw new ExpiredHeader();
  }
  const challenge = b64iv + '.' + b64encrypted;
  const signingAccount = web3.eth.accounts.recover(challenge, sign);
  logger.debug('authentication challenge signed by: ' + signingAccount);
  const [rows] = await sql.query('SELECT id FROM collector ' +
      ' WHERE eth_addr = ' + signingAccount);
  if (rows.length === 0) {
    throw new NoCollectorForWalletError(signingAccount);
  } else if (rows.length !== 1) {
    throw new TechnicalError();
  } else {
    logger.debug('Found collector ' + rows[0].id + ' for ' + signingAccount);
    return {id: rows[0].id, level: level};
  }
};

/**
 * @returns {string} base64 encoded string of the form iv.challenge to send
 *           as challenge.
 */
module.exports.createChallenge = function createChallenge() {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, AUTH_SECRET, iv);
  const message = Date.now().toString();
  const encrypted = Buffer.concat(
      [cipher.update(message,'utf8'), cipher.final()]);
  const res = iv.toString('base64') + '.' + encrypted.toString('base64');
  logger.debug('created challenge: ' + res);
  return res;
};
