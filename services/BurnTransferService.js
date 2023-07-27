import crypto from 'crypto';

import { auth, playintegrity } from '@googleapis/playintegrity';

import config from '../config.js';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';
import cipher from '../utils/cipher.js';

import NotFoundError from '../utils/NotFoundError.js';

import assetSvc from './AssetService.js';
import imgSvc from './ImgService.js';
import burnSvc from './BurnService.js';
import collectorSvc from './CollectorService.js';

const XFER_SECRET = Buffer.from(config.xfer.secret_b64, 'base64');
// 10 minutes default
const EXPIRE_TRANSFER_TOKEN_DELAY_MS = config.xfer.validity_ms ?? 600 * 1000;
// Allow device clock to be off by 1 minute.
const EXPIRE_HOST_TOKEN_DELAY_MS = 60 * 1000;

const authClient = await new auth.GoogleAuth({
  keyFile: config.play_integrity_account_file,
  scopes: ['https://www.googleapis.com/auth/playintegrity'],
}).getClient();
const playIntegrity = playintegrity({ auth: authClient, version: 'v1' }).v1;

/**
 * Transfer was generated more than EXPIRE_TRANSFER_TOKEN_DELAY_MS
 */
class TransferExpiredError extends Error {}
/**
 * burnId from nonce and URL do not match.
 */
class WrongNonceError extends Error {}

class NotOwnerError extends Error {}

class NotAppHostingError extends Error {
  constructor(...args) {
    super(...args);
    this.challenge = cipher.crypt(
      ['appChallenge', Date.now()].join('-'),
      XFER_SECRET,
    );
  }

  static checkChallenge(encrypted) {
    let s;
    let timestamp;
    try {
      let ts;
      [s, ts] = cipher.decrypt(encrypted, XFER_SECRET).split('-');
      timestamp = parseInt(ts, 10);
    } catch (err) {
      logger.error(`Error decrypting nonce. ${err.message} ${err.stack}`);
      throw new NotAppHostingError(err.message);
    }
    if (s !== 'appChallenge') {
      throw new NotAppHostingError('Not appChallenge challenge');
    }
    const now = Date.now();
    if (timestamp > now || timestamp + EXPIRE_HOST_TOKEN_DELAY_MS < now) {
      if (config.env === 'dev') {
        logger.error('Invalid Integrity token BYPASSED in DEV');
      } else {
        throw new NotAppHostingError('Nonce expired');
      }
    }
  }
}

async function transferStatus(editionId, rank) {
  const [rows] = await sql.query(
    `SELECT encryption_status, public_key FROM burn
     WHERE edition_id=? AND rank=?`,
    [editionId, rank],
  );
  if (rows.length === 0) {
    throw new NotFoundError(`No burn for ${editionId}/${rank}`);
  }
  if (rows.length > 1) {
    logger.error(`Too many rows for ${editionId}/${rank}. Using first`);
  }
  const encStatus = rows[0].encryption_status;
  const hasKey = rows[0].public_key !== undefined;
  if (!hasKey) {
    return 'keys-not-provided';
  }
  return encStatus === null ? 'accessible' : 'encryption-in-progress';
}

async function initTransfer(editionId, rank, userId, ln) {
  const ownerId = await burnSvc.getOwnerByEditionAndRank(editionId, rank);
  logger.debug(`Does ${userId} own ${editionId}/${rank} ? ${ownerId} does.`);
  if (ownerId !== userId) {
    throw new NotOwnerError(`${userId} does not own ${editionId}/${rank}`);
  }
  const encrypted = cipher.crypt(
    [Date.now(), editionId, rank, userId].join('-'),
    XFER_SECRET,
  );
  const transferMsg = ln.bestForKey('transfer');
  const hostnonce = `${transferMsg} ${encrypted.toString('base64')}`;
  logger.debug(`encrypted: ${hostnonce}`);
  return { hostnonce };
}

async function unhost(editionId, rank, userId) {
  logger.debug(`${userId} requested to unhosting burn ${editionId}/${rank}`);
  const ownerId = await burnSvc.getOwnerByEditionAndRank(editionId, rank);
  if (ownerId !== userId) {
    throw new NotOwnerError(`${userId} does not own ${editionId}${rank}`);
  }
  // Use our own public key to encrypt contents
  const wbPubKey = crypto.createECDH('prime256v1').setPrivateKey(
    config.asset.private_key_hex,
    'hex',
  ).getPublicKey('hex');
  await assetSvc.changeBurnDevice(editionId, rank, `0x${wbPubKey}`, null);
  return 'encryption-in-progress';
}

async function checkHeader(authHeader) {
  logger.debug(`Analyzing auth host header: ${authHeader}`);
  if (!(authHeader && authHeader.startsWith('Bearer '))) {
    throw new NotAppHostingError('No header provided for host');
  }
  if (authHeader.slice(7, 10) === 'wbr') {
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
  } else if (authHeader.slice(7, 14) === 'android') {
    const eqIdx = authHeader.indexOf('=', 15);
    const packageName = authHeader.slice(15, eqIdx);
    const integrityToken = authHeader.slice(eqIdx + 1);
    let data;
    try {
      ({ data } = await playIntegrity.decodeIntegrityToken({
        packageName, requestBody: { integrityToken },
      }));
    } catch (err) {
      logger.error(`Unable to decode integrity token: ${err.stack}`);
      throw new NotAppHostingError(err.message);
    }
    const {
      requestDetails: { nonce },
      deviceIntegrity: { deviceRecognitionVerdict },
      accountDetails: { appLicensingVerdict },
    } = data.tokenPayloadExternal;
    logger.info(`Integrity: nonce=${nonce}, dev=${deviceRecognitionVerdict}, app=${appLicensingVerdict}`);
    NotAppHostingError.checkChallenge(nonce);
    if (appLicensingVerdict !== 'LICENSED') {
      throw new NotAppHostingError('Application not licensed.');
    }
    if (!deviceRecognitionVerdict.includes('MEETS_DEVICE_INTEGRITY')) {
      throw new NotAppHostingError('Device integrity compromised !');
    }
  } else {
    throw new NotAppHostingError('Wrong realm for host');
  }
}

async function host(
  editionId,
  rank,
  signednonce,
  publicKey,
  authHdr,
  deviceName,
) {
  await checkHeader(authHdr);
  logger.debug(`signednonce: ${signednonce}`);
  const startSignature = signednonce.lastIndexOf('-');
  const hostnonce = signednonce.slice(0, startSignature);
  const signature = signednonce.slice(startSignature + 1);
  logger.debug(`nonce | signature: ${hostnonce} | ${signature}`);
  const startB64 = hostnonce.lastIndexOf(' ');
  let genTime;
  let xferEditionId;
  let xferRank;
  let xferBuyerId;
  try {
    let rankAndBuyer;
    const clear = cipher.decrypt(hostnonce.slice(startB64 + 1), XFER_SECRET);
    [genTime, xferEditionId, ...rankAndBuyer] = clear.split('-');
    [xferRank, xferBuyerId] = rankAndBuyer.map((e) => parseInt(e, 10));
    logger.debug(`Tranfer nonce is for ${xferEditionId}/${xferRank}`);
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
  if (editionId !== undefined && rank !== undefined && (
    xferEditionId !== editionId || xferRank !== rank
  )) {
    logger.error(
      `Tranfer for ${xferEditionId}/${xferRank} invalid to host ${editionId}/${rank}`,
    );
    throw new WrongNonceError('Transfer nonce not for this burn');
  }
  const { contractid, tokenid } = await burnSvc.getContractAndNFT(
    xferEditionId,
    xferRank,
  );
  const ownerId = await burnSvc.getOwnerByEditionAndRank(
    xferEditionId,
    xferRank,
  );
  if (ownerId !== xferBuyerId) {
    logger.info(`Owner changed: xfer=${xferBuyerId}, db=${ownerId}`);
    throw new NotOwnerError('Transfer nonce not from burn owner');
  }
  if (contractid) {
    const [ethOwner, { ethAddr }] = await Promise.all([
      web3.PNFT[contractid].methods.ownerOf(tokenid).call(),
      collectorSvc.getCollectorById(ownerId),
    ]);
    logger.debug(`owner from blockchain : ${ethOwner}`);
    logger.debug(`account from collector : ${ethAddr}`);
    if (ethOwner.toUpperCase() !== ethAddr.toUpperCase()) {
      logger.error(`Different chain and DB owners: ${ethOwner}/${ethAddr}`);
      throw new NotOwnerError('Transfer nonce not from NFT owner');
    }
  } else {
    logger.info(`Transfer burn ${xferEditionId}/${xferRank} not on chain !`);
  }
  await assetSvc.changeBurnDevice(
    xferEditionId,
    xferRank,
    publicKey,
    deviceName,
  );
  const burn = await burnSvc.getBurnInfo(xferEditionId, xferRank);
  burn.editions[0].img = imgSvc.editionImgForApp(xferEditionId, burn.dns);
  return burn;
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
