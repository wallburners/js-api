import crypto from 'crypto';

import { auth, playintegrity } from '@googleapis/playintegrity';

import config from '../config.js';

import { appIDs, packageNames } from '../resources/brand-config.js';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import cipher from '../utils/cipher.js';
import {
  checkAttestationWithKey,
  checkSecondaryAttestation,
  NotAppHostingError,
  XFER_SECRET,
  EXPIRE_HOST_TOKEN_DELAY_MS,
} from '../utils/appAttest.js';

import NotFoundError from '../utils/NotFoundError.js';

import assetSvc from './AssetService.js';
import imgSvc from './ImgService.js';
import burnSvc from './BurnService.js';
import collectorSvc from './CollectorService.js';
import contractSvc from './ContractService.js';

// 10 minutes default
const EXPIRE_TRANSFER_TOKEN_DELAY_MS = config.xfer.validity_ms ?? 600 * 1000;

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

function splitNonce(nonce) {
  if (nonce.length < 128) {
    return [nonce];
  }
  // Last 128 chars are the pub key
  return [nonce.slice(0, -128), nonce.slice(-128)];
}

function checkPlayIntegrityResponse(data, hostPubKey, devBypass = false) {
  const {
    requestDetails: { nonce, requestPackageName, timestampMillis },
    appIntegrity: { appRecognitionVerdict, packageName },
    deviceIntegrity: { deviceRecognitionVerdict },
    accountDetails: { appLicensingVerdict },
  } = data.tokenPayloadExternal;
  logger.info(`Integrity: nonce=${nonce}, dev=${deviceRecognitionVerdict}, app=${appLicensingVerdict}`);
  // Using config.env and not devByPass to be able to test with
  // an old generated token.
  const [challenge, hostPubKeyHex] = splitNonce(nonce);
  if (hostPubKeyHex === undefined) {
    logger.error('Old (<1.4.3) app authenticating. Soon DEPRECATED.');
  } else if (hostPubKeyHex !== hostPubKey.slice(4)) {
    logger.error(
      `Different pubKey: integrity token=${hostPubKeyHex}, req=${hostPubKey}`,
    );
    throw new NotAppHostingError('Pub Key incoherent with device integrity');
  }
  NotAppHostingError.checkChallenge(challenge, config.env === 'dev');
  if (appLicensingVerdict !== 'LICENSED') {
    throw new NotAppHostingError('Application not licensed.');
  }
  if (!deviceRecognitionVerdict.includes('MEETS_DEVICE_INTEGRITY')) {
    throw new NotAppHostingError('Device integrity compromised !');
  }
  const now = Date.now();
  if (now > parseInt(timestampMillis, 10) + EXPIRE_HOST_TOKEN_DELAY_MS) {
    const msg = `Old integrity token: ${now} vs ${timestampMillis}`;
    if (devBypass) {
      logger.error(`${msg} BYPASSED in dev`);
    } else {
      logger.error(msg);
      throw new NotAppHostingError('Integrity token too old');
    }
  }
  if (!packageNames.includes(requestPackageName)) {
    throw new NotAppHostingError(`Token requested for ${requestPackageName}`);
  }
  if (appRecognitionVerdict !== 'PLAY_RECOGNIZED') {
    const msg = `App not from PlayStore ${appRecognitionVerdict}`;
    if (devBypass) {
      logger.error(`${msg} BYPASSED in dev`);
    } else if (config.env === 'int') {
      logger.error(`${msg} BYPASSED in int`);
    } else {
      throw new NotAppHostingError(msg);
    }
  }
  if (!packageNames.includes(packageName)) {
    throw new NotAppHostingError(`Invalid android app: ${packageName}`);
  }
}

async function checkHeader(authHeader, hostPubKey) {
  logger.debug(`Analyzing auth host header: ${authHeader}`);
  if (!(authHeader && authHeader.startsWith('Bearer '))) {
    throw new NotAppHostingError('No header provided for host');
  }
  if (
    authHeader.slice(7) === 'sesame for screenshots'
    && ['dev', 'int'].includes(config.env)
  ) {
    logger.warn('Consciously letting app access for screenshots in dev/int');
  } else if (authHeader.slice(7, 10) === 'wbr') {
    logger.error('App still using wbr Authent. Soon DEPRECATED');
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
    checkPlayIntegrityResponse(data, hostPubKey, config.env === 'dev');
  } else if (authHeader.slice(7, 10) === 'ios') {
    const eqIdx = authHeader.indexOf('=', 11);
    const bundleId = authHeader.slice(11, eqIdx);
    const [challenge, kidB64, attest] = authHeader.slice(eqIdx + 1).split('.');
    logger.debug(`b=${bundleId}, c=${challenge}, kid=${kidB64}, a=${attest}`);
    NotAppHostingError.checkChallenge(challenge, config.env === 'dev');
    if (kidB64 === 'n') {
      const {
        appId,
        keyId,
        pubKey,
        receipt,
      } = await checkAttestationWithKey(
        challenge,
        hostPubKey,
        Buffer.from(attest, 'base64'),
      );
      if (!appIDs.includes(appId)) {
        const msg = `App ${appId} is not a valid app for hosting.`;
        logger.warn(msg);
        throw new NotAppHostingError(msg);
      }
      const [res] = await sql.query(
        `INSERT INTO app_attest (key_id, pub_key_der, receipt, app_id)
         VALUES (0x${keyId}, 0x${pubKey.toString('hex')},
                 0x${receipt.toString('hex')}, ?)`,
        [appId],
      );
      if (res.affectedRows !== 1) {
        const msg = `Could not insert key ${keyId} for app ${appId}`;
        logger.warn(`${msg} : ${JSON.stringify(res)}`);
        throw new NotAppHostingError(msg);
      }
    } else {
      const keyId = Buffer.from(kidB64, 'base64').toString('hex');
      const [rows] = await sql.query(
        `SELECT * FROM app_attest WHERE key_id=0x${keyId}`,
      );
      if (rows.length !== 1) {
        const msg = `App attest: no key found for key ${keyId}. Regen key.`;
        logger.warn(msg);
        throw new NotAppHostingError(msg, true);
      }
      const { signCount } = await checkSecondaryAttestation(
        challenge,
        hostPubKey,
        Buffer.from(attest, 'base64'),
        rows[0].pub_key_der,
        rows[0].app_id,
      );
      // Check counter as per https://developer.apple.com/documentation/devicecheck/validating_apps_that_connect_to_your_server #5
      const prevSignCount = rows[0].last_sign_count;
      if (signCount <= prevSignCount) {
        const msg = `Bad signCount: ${signCount}<=${prevSignCount}. Regen Key.`;
        logger.warn(msg);
        throw new NotAppHostingError(msg, true);
      } else if (signCount > prevSignCount + 1) {
        logger.warn(
          `Sign count leap: ${signCount}, expecting ${prevSignCount + 1}`,
        );
      }
      // Force new key every 50 hosts or after 30 days
      if (signCount > 50) {
        logger.warn(`Too many uses of key ${keyId}. Regen key`);
        throw new NotAppHostingError('Too many signs with this key', true);
      }
      if (rows[0].created.getTime() < Date.now() - 30 * 24 * 3600) {
        logger.warn(`Key ${keyId} is too old (${rows[0].created}). Regen key`);
        throw new NotAppHostingError('Attestation key is too old', true);
      }
      const [res] = await sql.query(
        `UPDATE app_attest SET last_sign_count=?, last_use=CURRENT_TIMESTAMP()
         WHERE key_id=0x${keyId}`,
        [signCount],
      );
      if (res.affectedRows !== 1) {
        const msg = `Could not update sign_count for key ${keyId}`;
        logger.warn(`${msg} : ${JSON.stringify(res)}`);
        throw new NotAppHostingError(msg);
      }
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
  await checkHeader(authHdr, publicKey);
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
    const contractInfo = await contractSvc.getContractById(contractid);
    const contract = await contractInfo.smartContract();
    const [ethOwner, { ethAddr }] = await Promise.all([
      contract.methods.ownerOf(tokenid).call(),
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
  forTesting: { checkPlayIntegrityResponse },
};
