import crypto from 'crypto';

import config from '../config.js';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import NotFoundError from '../utils/NotFoundError.js';

import assetSvc from './AssetService.js';
import burnSvc from './BurnService.js';

const nonceAlgorithm = 'aes-256-ctr';
const XFER_SECRET = Buffer.from(config.xfer.secret_b64, 'base64');
const EXPIRE_HOST_DELAY_MS = 60 * 24 * 3600 * 1000;

/**
 * Transfer was generated more than EXPIRE_HOST_DELAY_MS
 */
class TransferExpiredError extends Error {}
/**
 * burnId from nonce and URL do not match.
 */
class WrongNonceError extends Error {}

class NotOwnerError extends Error {}

async function transferStatus(burnId) {
  const [rows] = await sql.query(
    `SELECT encryption_status, public_key FROM burn WHERE nft_id = ${burnId}`,
  );
  if (rows.length === 0) {
    throw new NotFoundError(`No burn for ${burnId}`);
  }
  if (rows.length > 1) {
    logger.error(`Too many rows (${rows.length}) for ${burnId}. Using first`);
  }
  const encStatus = rows[0].encryption_status;
  const hasKey = rows[0].public_key !== undefined;
  if (!hasKey) {
    return 'keys-not-provided';
  }
  return encStatus === null ? 'accessible' : 'encryption-in-progress';
}

async function initTransfer(burnId, userId) {
  const ownerId = await burnSvc.getOwner(burnId);
  logger.debug(`Does ${userId} owns ${burnId} ? ${ownerId} does.`);
  if (ownerId !== userId) {
    throw new NotOwnerError(`${userId} does not own ${burnId}`);
  }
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
}

async function unhost(burnId, userId) {
  logger.debug(`${userId} requested to unhosting burn ${burnId}`);
  const ownerId = await burnSvc.getOwner(burnId);
  if (ownerId !== userId) {
    throw new NotOwnerError(`${userId} does not own ${burnId}`);
  }
  // Use our own public key to encrypt contents
  const wbPubKey = crypto.createECDH('secp256k1').setPrivateKey(
    config.asset.private_key_hex,
    'hex',
  ).getPublicKey('hex');
  await assetSvc.changeBurnDevice(burnId, `0x${wbPubKey}`, null);
  return 'encryption-in-progress';
}

async function host(burnId, signednonce, publicKey, deviceName) {
  logger.debug(`signednonce: ${signednonce}`);
  const [hostnonce, signature] = signednonce.split('-');
  logger.debug(`nonce: ${hostnonce}`);
  const iv = Buffer.from(hostnonce.substr(2, 32), 'hex');
  const content = Buffer.from(hostnonce.substr(34), 'hex');
  let genTime;
  let xferBurnId;
  try {
    const decipher = crypto.createDecipheriv(nonceAlgorithm, XFER_SECRET, iv);

    const decrypted = Buffer.concat([
      decipher.update(content),
      decipher.final(),
    ]).toString('utf8');
    [genTime, xferBurnId] = decrypted.split('-');
  } catch (err) {
    logger.error(err);
    throw new WrongNonceError(err.message);
  }
  if (Date.now() - genTime > EXPIRE_HOST_DELAY_MS) {
    logger.error(`Tranfer nonce generated at ${genTime} expired.`);
    throw new TransferExpiredError('Transfer nonce not valid anymore');
  }
  if (xferBurnId !== burnId) {
    logger.error(`Tranfer for ${xferBurnId} invalid to host burn ${burnId}`);
    throw new WrongNonceError('Transfer nonce not for this burn');
  }
  let nonceAccount;
  try {
    nonceAccount = web3.eth.accounts.recover(hostnonce, signature);
  } catch (err) {
    logger.error(err);
    throw new WrongNonceError(err.message);
  }
  logger.debug(`account from nonce : ${nonceAccount}`);
  const ethOwner = await web3.WBR.methods.ownerOf(burnId).call();
  logger.debug(`owner from blockchain : ${ethOwner}`);
  if (ethOwner.toUpperCase() !== nonceAccount.toUpperCase()) {
    throw new WrongNonceError('Transfer nonce not from burn owner');
  }
  await assetSvc.changeBurnDevice(burnId, publicKey, deviceName);
  return 'encryption-in-progress';
}

export default {
  initTransfer,
  transferStatus,
  host,
  unhost,
  NotOwnerError,
  WrongNonceError,
  TransferExpiredError,
};
