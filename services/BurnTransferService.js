const crypto = require('crypto');

const config = require('../config');

const logger = require('../utils/logger');
const sql = require('../utils/db');
const web3 = require('../utils/web3');

const assetSvc = require('./AssetService');

const nonceAlgorithm = 'aes-256-ctr';
const XFER_SECRET = Buffer.from(config.xfer.secret_b64, 'base64');
const EXPIRE_HOST_DELAY_MS = 120000;

/**
 * Transfer was generated more than EXPIRE_HOST_DELAY_MS
 */
class TransferExpired extends Error {}
/**
 * burnId from nonce and URL do not match.
 */
class WrongNonce extends Error {}

module.exports.transferStatus = async function transferStatus(burnId) {
  const [rows] = await sql.query(
    `SELECT encryption_status, public_key FROM burn WHERE nft_id = ${burnId}`,
  );
  const encStatus = rows[0].encryption_status;
  const hasKey = rows[0].public_key !== undefined;
  if (!hasKey) {
    return 'keys-not-provided';
  }
  return encStatus ? 'accessible' : 'encryption-in-progress';
};

module.exports.initTransfer = async function initTransfer(burnId) {
  const iv = crypto.randomBytes(16);
  logger.debug(`iv: ${iv.toString('hex')}`);
  const cipher = crypto.createCipheriv(nonceAlgorithm, XFER_SECRET, iv);
  const message = `${Date.now().toString()}-${burnId}`;
  const encrypted = Buffer.concat(
    [iv, cipher.update(message), cipher.final()],
  );
  const hostnonce = `0x${encrypted.toString('hex')}`;
  logger.debug(`encrypted: ${hostnonce}`);
  return { hostnonce };
};

module.exports.host = async function host(burnId, signednonce, publicKey) {
  logger.debug(`signednonce: ${signednonce}`);
  const [hostnonce, signature] = signednonce.split('-');
  logger.debug(`nonce: ${hostnonce}`);
  const iv = Buffer.from(hostnonce.substr(2, 32), 'hex');
  const content = Buffer.from(hostnonce.substr(34), 'hex');
  const decipher = crypto.createDecipheriv(nonceAlgorithm, XFER_SECRET, iv);

  const decrypted = Buffer.concat([
    decipher.update(content),
    decipher.final(),
  ]).toString('utf8');
  const [genTime, xferBurnId] = decrypted.split('-');
  if (Date.now() - genTime > EXPIRE_HOST_DELAY_MS) {
    logger.error(`Tranfer nonce generated at ${genTime} expired.`);
    throw new TransferExpired('Transfer nonce not valid anymore');
  }
  if (xferBurnId !== burnId) {
    logger.error(`Tranfer for ${xferBurnId} invalid to host burn ${burnId}`);
    throw new WrongNonce('Transfer nonce not for this burn');
  }
  const nonceAccount = web3.eth.accounts.recover(hostnonce, signature);
  logger.debug(`account from nonce : ${nonceAccount}`);
  const ethOwner = await web3.WBR.methods.ownerOf(burnId).call();
  logger.debug(`owner from blockchain : ${ethOwner}`);
  if (ethOwner.toUpperCase() !== nonceAccount.toUpperCase()) {
    throw new WrongNonce('Transfer nonce not from burn owner');
  }
  await assetSvc.changeBurnDevice(burnId, publicKey);
  return 'encryption-in-progress';
};
