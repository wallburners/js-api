import assert from 'assert';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { pipeline } from 'stream/promises';

import sql from '../../utils/db.js';
import logger from '../../utils/logger.js';

import config from '../../config.js';
import assetSvc from '../../services/AssetService.js';

import data from '../helpers/data.js';
import hashfile from '../helpers/hashfile.js';

// This is not cheating : just getting the WB pub key.
const WB_PUB_KEY = crypto.createECDH('prime256v1').setPrivateKey(
  config.asset.private_key_hex,
  'hex',
).getPublicKey();

async function waitForEncryptionToComplete() {
  let encStatus = 'in-progress';
  let row;
  while (encStatus !== null) {
    // eslint-disable-next-line no-await-in-loop
    [row] = await sql.query(
      `SELECT encryption_status FROM burn WHERE nft_id=${data.banksyBurn}`,
    );
    assert.equal(row.length, 1);
    encStatus = row[0].encryption_status;
    //  Check only every 10 ms
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => { setTimeout(resolve, 10); });
  }
}

async function checkEncryption(clearFile, encryptedFile, secret) {
  const [rows] = await sql.query(
    `SELECT iv FROM burn WHERE nft_id=${data.banksyBurn}`,
  );
  const { iv } = rows[0];
  const hashOrigF = await hashfile(clearFile);
  const tmpFile = path.join(config.asset.folder, 'tmp');
  const input = fs.createReadStream(encryptedFile);
  const output = fs.createWriteStream(tmpFile);
  const decipher = crypto.createDecipheriv('aes-256-cbc', secret, iv);
  await pipeline(input, decipher, output);
  const hashAfterDec = await hashfile(tmpFile);
  await fs.promises.unlink(tmpFile);
  assert.strictEqual(hashAfterDec, hashOrigF);
}

describe('Encryption when changing burn device', () => {
  it('Encryption from clear file', async () => {
    await sql.query(
      `UPDATE burn SET public_key=NULL, encryption_status=NULL
       WHERE nft_id=${data.banksyBurn}`,
    );
    const keyPair = crypto.createECDH('prime256v1');
    const pubKey = keyPair.generateKeys('hex');

    await assetSvc.changeBurnDevice(
      data.banksyEdition.toString(),
      data.banksyRank,
      `0x${pubKey}`,
      'WBR7',
    );
    await waitForEncryptionToComplete();
    const secret = keyPair.computeSecret(WB_PUB_KEY);
    const origFolder = path.join(
      config.asset.folder,
      'private',
      data.banksyEdition.toString(),
    );
    const encryptFolder = path.join(
      config.asset.folder,
      'exclusive',
      data.banksyEdition.toString(),
      data.banksyRank.toString(),
      `0x${pubKey}`,
    );
    let origFileName = path.join(origFolder, 'balloon.jpg');
    let encryptedFileName = path.join(encryptFolder, 'balloon.jpg');
    await checkEncryption(origFileName, encryptedFileName, secret);
    origFileName = path.join(origFolder, 'shred-balloon.mp4');
    encryptedFileName = path.join(encryptFolder, 'shred-balloon.mp4');
    await checkEncryption(origFileName, encryptedFileName, secret);
  });

  it('Encryption from encrypted file', async () => {
    const [rows] = await sql.query(
      `SELECT public_key FROM burn WHERE nft_id=${data.banksyBurn}`,
    );
    assert.strictEqual(rows.length, 1);
    assert.notEqual(rows[0].public_key, null);
    const keyPair = crypto.createECDH('prime256v1');
    const pubKey = keyPair.generateKeys('hex');

    await assetSvc.changeBurnDevice(
      data.banksyEdition,
      data.banksyRank,
      `0x${pubKey}`,
      'ABO2',
    );
    await waitForEncryptionToComplete();
    const secret = keyPair.computeSecret(WB_PUB_KEY);
    const origFolder = path.join(
      config.asset.folder,
      'private',
      data.banksyEdition.toString(),
    );
    const encryptFolder = path.join(
      config.asset.folder,
      'exclusive',
      data.banksyEdition.toString(),
      data.banksyRank.toString(),
      `0x${pubKey}`,
    );
    let origFileName = path.join(origFolder, 'balloon.jpg');
    let encryptedFileName = path.join(encryptFolder, 'balloon.jpg');
    await checkEncryption(origFileName, encryptedFileName, secret);
    origFileName = path.join(origFolder, 'shred-balloon.mp4');
    encryptedFileName = path.join(encryptFolder, 'shred-balloon.mp4');
    await checkEncryption(origFileName, encryptedFileName, secret);
  });

  it('Encrypt corrupted file should fail', async () => {
    const [rows] = await sql.query(
      `SELECT public_key FROM burn WHERE nft_id=${data.banksyBurn}`,
    );
    assert.strictEqual(rows.length, 1);
    const src = path.join(
      config.asset.folder,
      'exclusive',
      data.banksyEdition.toString(),
      data.banksyRank.toString(),
      `0x${rows[0].public_key.toString('hex')}`,
      'balloon.jpg',
    );
    assert.ok(fs.existsSync(src));
    const fd = fs.openSync(src, 'a');
    fs.writeSync(fd, 'corruption', 1970);
    fs.closeSync(fd);

    const keyPair = crypto.createECDH('prime256v1');
    const pubKey = keyPair.generateKeys('hex');
    const vanillaLE = logger.error;
    let called = false;
    logger.error = (...args) => {
      called = true;
      vanillaLE(...args);
    };
    await assetSvc.changeBurnDevice(
      data.banksyEdition,
      data.banksyRank,
      `0x${pubKey}`,
      'ABO3',
    );
    await new Promise((resolve) => { setTimeout(resolve, 500); });
    logger.error = vanillaLE;
    assert.ok(called, 'Error should have been called');
    const [row] = await sql.query(
      `SELECT encryption_status FROM burn WHERE nft_id=${data.banksyBurn}`,
    );
    assert.strictEqual(row.length, 1);
    // It never completes.
    assert.strictEqual(row[0].encryption_status, 'in-progress');
  });

  it('Re-encrypting while encryption in progress should fail', async () => {
    await sql.query(
      `UPDATE burn SET encryption_status=NULL, public_key=NULL, iv=NULL
       WHERE nft_id=${data.banksyBurn}`,
    );

    const keyPair = crypto.createECDH('prime256v1');
    const pubKey1 = keyPair.generateKeys('hex');
    const pubKey2 = keyPair.generateKeys('hex');
    await assetSvc.changeBurnDevice(
      data.banksyEdition,
      data.banksyRank,
      `0x${pubKey1}`,
      'ABO4',
    );
    try {
      await assetSvc.changeBurnDevice(
        data.banksyEdition,
        data.banksyRank,
        `0x${pubKey2}`,
        'ABO5',
      );
      assert.fail(
        'Launch an encryption before previous one completes = corruption.',
      );
    } catch (err) {
      assert.ok(err instanceof assetSvc.EncryptionInProgressError);
    }
    await waitForEncryptionToComplete();
  });

  it('Add certificate after hosting should encrypt', async () => {
    const src = path.join(
      config.asset.folder,
      'private/2/1-certificat-authent.pdf',
    );
    await assetSvc.setAsset(
      data.banksyEdition.toString(),
      'certificat-auth-forgot',
      fs.createReadStream(src),
      undefined,
      undefined,
      1,
    );
    const [rows] = await sql.query(
      `SELECT public_key FROM burn WHERE nft_id=${data.banksyBurn}`,
    );
    const pubKey = `0x${rows[0].public_key.toString('hex')}`;
    const encryptFolder = path.join(
      config.asset.folder,
      'exclusive',
      data.banksyEdition.toString(),
      data.banksyRank.toString(),
      pubKey,
    );
    const newEncryptedFileName = path.join(
      encryptFolder,
      '1-certificat-auth-forgot.pdf',
    );
    const oldEncryptedFileName = path.join(
      encryptFolder,
      '1-certificat-authent.pdf',
    );
    const newHash = await hashfile(newEncryptedFileName);
    const oldHash = await hashfile(oldEncryptedFileName);
    assert.strictEqual(newHash, oldHash);
  });

  it('Add image after hosting should encrypt', async () => {
    const src = path.join(config.asset.folder, 'private/1/balloon.jpg');
    await assetSvc.setAsset(
      data.banksyEdition.toString(),
      'balloon-forgot',
      fs.createReadStream(src),
    );
    const [rows] = await sql.query(
      `SELECT public_key FROM burn WHERE nft_id=${data.banksyBurn}`,
    );
    const pubKey = `0x${rows[0].public_key.toString('hex')}`;
    const encryptFolder = path.join(
      config.asset.folder,
      'exclusive',
      data.banksyEdition.toString(),
      data.banksyRank.toString(),
      pubKey,
    );
    const newEncryptedFileName = path.join(encryptFolder, 'balloon-forgot.jpg');
    const oldEncryptedFileName = path.join(encryptFolder, 'balloon.jpg');
    const newHash = await hashfile(newEncryptedFileName);
    const oldHash = await hashfile(oldEncryptedFileName);
    assert.strictEqual(newHash, oldHash);
  });

  after(async () => {
    // Reset data back to original name
    await sql.query(
      `UPDATE burn SET device_name='Nokia 9110'
       WHERE nft_id=${data.banksyBurn}`,
    );
    await sql.query(
      `DELETE FROM asset
       WHERE edition_id=${data.banksyEdition}
       AND name LIKE '%-forgot%'`,
    );
  });
});
