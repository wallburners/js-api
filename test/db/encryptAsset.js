const assert = require('assert');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');

const sql = require('../../utils/db');

const config = require('../../config');
const assetSvc = require('../../services/AssetService');

const { banksyBurn, banksyEdition } = require('../helpers/data');
const hashfile = require('../helpers/hashfile');

// This is not cheating : just getting the WB pub key.
const WB_PUB_KEY = crypto.createECDH('secp256k1').setPrivateKey(
  config.asset.private_key_hex, 'hex',
).getPublicKey();

async function waitForEncryptionToComplete() {
  let encStatus = 'in-progress';
  let row;
  while (encStatus !== null) {
    // eslint-disable-next-line no-await-in-loop
    [row] = await sql.query(
      `SELECT encryption_status FROM burn WHERE nft_id=${banksyBurn}`,
    );
    assert.equal(row.length, 1);
    encStatus = row[0].encryption_status;
    //  Check only every 10 ms
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

async function checkEncryption(clearFile, encryptedFile, secret) {
  const hashOrigF = await hashfile(clearFile);
  execSync(
    `openssl enc -aes256 -d -iter 1000 -k ${secret} -in ${encryptedFile} \
     -out ${config.asset.folder}/tmp`,
  );
  const hashAfterDec = await hashfile(`${config.asset.folder}/tmp`);
  await fs.promises.unlink(`${config.asset.folder}/tmp`);
  assert.equal(hashAfterDec, hashOrigF);
}

describe('Encryption when changing burn device', () => {
  it('Encryption from clear file', async () => {
    await sql.query(
      `UPDATE burn SET public_key=NULL WHERE nft_id=${banksyBurn}`,
    );
    const keyPair = crypto.createECDH('secp256k1');
    const pubKey = keyPair.generateKeys('hex');

    await assetSvc.changeBurnDevice(banksyBurn, `0x${pubKey}`);
    await waitForEncryptionToComplete();
    const secret = keyPair.computeSecret(WB_PUB_KEY).toString('hex');
    const origFolder = path.join(
      config.asset.folder, 'private', banksyEdition.toString(),
    );
    const encryptFolder = path.join(
      config.asset.folder, 'exclusive', banksyBurn, `0x${pubKey}`,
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
      `SELECT public_key FROM burn WHERE nft_id=${banksyBurn}`,
    );
    assert.strictEqual(rows.length, 1);
    assert.notEqual(rows[0].public_key, null);
    const keyPair = crypto.createECDH('secp256k1');
    const pubKey = keyPair.generateKeys('hex');

    await assetSvc.changeBurnDevice(banksyBurn, `0x${pubKey}`);
    await waitForEncryptionToComplete();
    const secret = keyPair.computeSecret(WB_PUB_KEY).toString('hex');
    const origFolder = path.join(
      config.asset.folder, 'private', banksyEdition.toString(),
    );
    const encryptFolder = path.join(
      config.asset.folder, 'exclusive', banksyBurn, `0x${pubKey}`,
    );
    let origFileName = path.join(origFolder, 'balloon.jpg');
    let encryptedFileName = path.join(encryptFolder, 'balloon.jpg');
    await checkEncryption(origFileName, encryptedFileName, secret);
    origFileName = path.join(origFolder, 'shred-balloon.mp4');
    encryptedFileName = path.join(encryptFolder, 'shred-balloon.mp4');
    await checkEncryption(origFileName, encryptedFileName, secret);
  });
});
