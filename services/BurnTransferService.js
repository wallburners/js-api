'use strict';

const crypto = require('crypto');
const {exec} = require('child_process');

const config = require('../config');
const logger = require('../utils/logger');
const sql = require('../utils/db');
const web3 = require('../utils/web3');
const wallburners = require('../Wallburners');

const TechnicalError = require('../utils/TechnicalError');

const nonceAlgorithm = 'aes-256-ctr';
const XFER_SECRET = Buffer.from(config.xfer.secret_b64, 'base64');
const ELLIPTIC_CURVE = 'secp256k1';
const EXPIRE_HOST_DELAY_MS = 120000;


/**
 * Transfer was generated more than EXPIRE_HOST_DELAY_MS
 */
class TransferExpired extends Error {};
/**
 * burnId from nonce and URL do not match.
 */
class WrongNonce extends Error {};

module.exports.transferStatus = async function transferStatus(burnId) {
  const [rows] = await sql.query('SELECT encryption_status, public_key ' +
      ' FROM burn WHERE nft_id = ' + burnId);
  const encStatus = rows[0].encryption_status;
  const hasKey = rows[0].public_key !== undefined;
  return !hasKey ? 'keys-not-provided' :
      ( encStatus ? 'accessible' : 'encryption-in-progress' );
};

module.exports.initTransfer = async function initTransfer(burnId) {
  const iv = crypto.randomBytes(16);
  logger.debug('iv: ' + iv.toString('hex'));
  const cipher = crypto.createCipheriv(nonceAlgorithm, XFER_SECRET, iv);
  const message = Date.now().toString() + '-' +burnId;
  const encrypted = Buffer.concat(
      [iv, cipher.update(message), cipher.final()]);
  const hostnonce = '0x' + encrypted.toString('hex');
  logger.debug('encrypted: ' + hostnonce);
  return {hostnonce: hostnonce};
};

module.exports.host = async function host(burnId, signednonce, privateKey,
    publicKey) {
  logger.debug('signednonce: ' + signednonce);
  const [hostnonce, signature] = signednonce.split('-');
  logger.debug('nonce: ' + hostnonce);
  const iv = Buffer.from(hostnonce.substr(2, 32), 'hex');
  const content = Buffer.from(hostnonce.substr(34), 'hex');
  const decipher = crypto.createDecipheriv(nonceAlgorithm, XFER_SECRET, iv);

  const decrypted = Buffer.concat([decipher.update(content), decipher.final()])
      .toString('utf8');
  const [genTime, xferBurnId] = decrypted.split('-');
  if (Date.now() - genTime > EXPIRE_HOST_DELAY_MS) {
    logger.error('Tranfer nonce generated at ' + genTime + ' expired.');
    throw new TransferExpired('Transfer nonce not valid anymore');
  }
  if (xferBurnId != burnId) {
    logger.error('Tranfer for ' + xferBurnId + ' invalid to host burn ' +
                 burnId);
    throw new WrongNonce('Transfer nonce not for this burn');
  }
  const nonceAccount = web3.eth.accounts.recover(hostnonce, signature);
  logger.debug('account from nonce :' + nonceAccount);
  const WB = new web3.eth.Contract(wallburners.abi, config.eth.WB_address);
  const ethOwner = await WB.methods.ownerOf(burnId).call();
  logger.debug('owner from blockchain :' + ethOwner);
  if (ethOwner.toUpperCase() !== nonceAccount.toUpperCase()) {
    throw new WrongNonce('Transfer nonce not from burn owner');
  }
  changeBurnDevice(burnId, publicKey);
  return 'encryption-in-progress';
};

/**
 *  Updates DB and launches the re-encryption with openssl
 *  @param {string} burnId starting with 0x
 *  @param {string} newPubKey provided by new device
 */
async function changeBurnDevice(burnId, newPubKey) {
  const [rows] = await sql.query('SELECT public_key FROM burn ' +
      ' WHERE nft_id = ' + burnId);
  const oldPubKey = rows[0].public_key;
  logger.debug('oldPubKey : ', oldPubKey);
  logger.debug('newPubKey : ' + newPubKey);
  const [res] = await sql.query('UPDATE burn SET old_public_key=public_key,' +
      ' public_key=' + newPubKey + ', encryption_status=\'in-progress\' ' +
      ' WHERE nft_id = ' + burnId);
  if (res.affectedRows !== 1 || res.changedRows !==1) {
    const msg = 'Problem setting pub key ' + newPubKey + ' to burn ' +burnId;
    logger.error(msg);
    throw new TechnicalError(msg);
  }
  const ecdh = crypto.createECDH(ELLIPTIC_CURVE);
  ecdh.setPrivateKey(config.asset.private_key_hex, 'hex');
  const secret = ecdh.computeSecret(newPubKey.substr(2), 'hex');
  const oldSecret = oldPubKey ? ecdh.computeSecret(oldPubKey) : undefined;
  let cmd = 'openssl enc -aes256 -k ' + secret.toString('hex') +
      ' -e -iter 1000 -out ' + config.asset.folder + '/' + burnId + '.new.jpg';
  if (oldSecret) {
    cmd = 'openssl enc -aes256 -k ' + oldSecret.toString('hex') +
      ' -d -iter 1000 -in ' + config.asset.folder + '/' + burnId + '.jpg ' +
      ' | ' + cmd;
  } else {
    cmd += ' -in ' + config.asset.folder + '/' + burnId + '.jpg';
  }
  logger.debug(cmd);
  exec(cmd, {}, async (err, stdout, stderr) => {
    if (err) {
      logger.error('Problem re-encrypting.', err);
    } else {
      logger.debug('Encryption complete for ' + burnId);
      exec('mv ' + config.asset.folder + '/' + burnId + '.new.jpg ' +
          config.asset.folder + '/' + burnId + '.jpg');
      const [res] = await sql.query('UPDATE burn SET old_public_key=NULL,' +
          ' encryption_status=NULL WHERE nft_id = ' + burnId);
      if (res.affectedRows !== 1 || res.changedRows !==1) {
        const msg = 'Problem marking encryption complete for burn ' +burnId;
        logger.error(msg);
      }
    }
  });
}
