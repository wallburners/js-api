import crypto from 'crypto';
import path from 'path';
import { readFile } from 'fs/promises';

import config from '../config.js';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import NotFoundError from '../utils/NotFoundError.js';

import Burn from '../models/Burn.js';

import assetSvc from './AssetService.js';
import burnSvc from './BurnService.js';
import editionSvc from './EditionService.js';

const nonceAlgorithm = 'aes-256-ctr';
const XFER_SECRET = Buffer.from(config.xfer.secret_b64, 'base64');
// 10 minutes default
const EXPIRE_TRANSFER_TOKEN_DELAY_MS = config.xfer.validity_ms ?? 600 * 1000;
// Allow device clock to be off by 1 minute.
const EXPIRE_HOST_TOKEN_DELAY_MS = 60 * 1000;

const TRANSFER_MSG = JSON.parse(await readFile(
  path.join('resources', 'transfer.msg.json'),
  'utf8',
));

/**
 * Transfer was generated more than EXPIRE_TRANSFER_TOKEN_DELAY_MS
 */
class TransferExpiredError extends Error {}
/**
 * burnId from nonce and URL do not match.
 */
class WrongNonceError extends Error {}

class NotOwnerError extends Error {}

class NotAppHostingError extends Error {}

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

async function initTransfer(burnId, userId, ln) {
  const ownerId = await burnSvc.getOwner(burnId);
  logger.debug(`Does ${userId} own ${burnId} ? ${ownerId} does.`);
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
  const hostnonce = `${ln.best(TRANSFER_MSG)} ${encrypted.toString('base64')}`;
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
  const wbPubKey = crypto.createECDH('prime256v1').setPrivateKey(
    config.asset.private_key_hex,
    'hex',
  ).getPublicKey('hex');
  await assetSvc.changeBurnDevice(burnId, `0x${wbPubKey}`, null);
  return 'encryption-in-progress';
}

function checkHeader(authHeader) {
  if (config.app.secret_b64 === undefined) {
    logger.warn(`Bypassing auth host header analysis: ${authHeader}`);
  }
  logger.debug(`Analyzing auth host header: ${authHeader}`);
  if (!(authHeader && authHeader.startsWith('Bearer '))) {
    throw new NotAppHostingError('No header provided for host');
  }
  if (authHeader.slice(7, 10) !== 'wbr') {
    throw new NotAppHostingError('Wrong realm for host');
  }
  const secret = Buffer.from(config.app.secret_b64, 'base64');
  const ciphered = Buffer.from(authHeader.slice(11), 'base64');
  const iv = ciphered.slice(0, 16);
  logger.debug('IV:', iv.toString('hex'));
  const cipheredPayload = ciphered.slice(16);
  logger.debug('Ciphered:', cipheredPayload.toString('hex'));
  const decipher = crypto.createDecipheriv('aes-256-cbc', secret, iv);
  const res = Buffer.concat(
    [decipher.update(cipheredPayload), decipher.final()],
  ).toString();
  const now = Date.now();
  const appTS = parseInt(res, 10) * 1000;
  if (Math.abs(appTS - now) > EXPIRE_HOST_TOKEN_DELAY_MS) {
    throw new NotAppHostingError('Invalid token');
  }
}

async function host(burnId, signednonce, publicKey, authHdr, deviceName) {
  checkHeader(authHdr);
  logger.debug(`signednonce: ${signednonce}`);
  const startSignature = signednonce.lastIndexOf('-');
  const hostnonce = signednonce.slice(0, startSignature);
  const signature = signednonce.slice(startSignature + 1);
  logger.debug(`nonce | signature: ${hostnonce} | ${signature}`);
  const startB64 = hostnonce.lastIndexOf(' ');
  const encrypted = Buffer.from(hostnonce.slice(startB64 + 1), 'base64');
  const iv = encrypted.slice(0, 16);
  const content = encrypted.slice(16);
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
    logger.error(err.stack);
    throw new WrongNonceError(err.message);
  }
  const now = Date.now();
  if (now - genTime > EXPIRE_TRANSFER_TOKEN_DELAY_MS) {
    logger.error(`Tranfer nonce generated at ${genTime} expired.`);
    throw new TransferExpiredError('Transfer nonce not valid anymore');
  }
  if (now < genTime) {
    logger.error('Tranfer nonce generated in the future.');
    throw new TransferExpiredError('Transfer nonce not valid');
  }
  if (xferBurnId !== burnId) {
    logger.error(`Tranfer for ${xferBurnId} invalid to host burn ${burnId}`);
    throw new WrongNonceError('Transfer nonce not for this burn');
  }
  let nonceAccount;
  try {
    nonceAccount = web3.eth.accounts.recover(hostnonce, signature);
  } catch (err) {
    logger.error(err.stack);
    throw new WrongNonceError(err.message);
  }
  logger.debug(`account from nonce : ${nonceAccount}`);
  const { editionId } = Burn.fromBurnId(burnId);
  const contractId = await editionSvc.getContractIdForEdition(editionId);
  const ethOwner = await web3.PNFT[contractId].methods.ownerOf(burnId).call();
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
  NotAppHostingError,
};
