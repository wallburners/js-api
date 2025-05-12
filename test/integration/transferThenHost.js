import assert from 'assert';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import fetch from 'node-fetch';
import { pipeline } from 'stream/promises';

import sql from '../../utils/db.js';
import config from '../../config.js';

import { login } from '../helpers/login.js';
import hashfile from '../helpers/hashfile.js';
import createBurnForAccount from '../helpers/createBurnForAccount.js';
import testConfig from '../config.js';

const CURVE = 'prime256v1';
const ownerLogin = await login();
const {
  tokenId: burnId,
  newRank,
  editionId,
  contract,
} = await createBurnForAccount(ownerLogin.accountAddr);

describe('Call Transfer then host', () => {
  it('get nonce and send it - DEPRECATED death@3.0.0', async () => {
    let res = await fetch(
      `${testConfig.server}/burntransfer/${burnId}`,
      { method: 'put', headers: { Authorization: ownerLogin.authHeader } },
    );
    assert.strictEqual(res.status, 200);
    let body = await res.json();
    assert.strictEqual(body.status, undefined);
    const nonce = body.hostnonce;
    const signed = await contract.signWithEOA(nonce, ownerLogin.account);
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const appSecret = Buffer.from(config.app.secret_b64, 'base64');
    const appIV = crypto.randomBytes(16);
    const now = Math.round(Date.now() / 1000).toString();
    const cipher = crypto.createCipheriv('aes-256-cbc', appSecret, appIV);
    const appToken = Buffer.concat(
      [appIV, cipher.update(now), cipher.final()],
    ).toString('base64');
    res = await fetch(`${testConfig.server}/burnhost/${burnId}`, {
      method: 'put',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer wbr=${appToken}`,
      },
      body: JSON.stringify({
        signednonce: `${nonce}-${signed}`,
        publickey: `0x${pubKey}`,
        devicename: 'iPhone de Gerard',
      }),
    });
    assert.strictEqual(res.status, 200);
    res = await fetch(
      `${testConfig.server}/burncontent/${burnId}/0x${pubKey}`,
    );
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.exclusivecontents.length, 3);
    assert.strictEqual(
      body.exclusivecontents[0].status,
      'encryption-in-progress',
    );
    let encStatus = '';
    while (encStatus !== 'accessible') {
      // eslint-disable-next-line no-await-in-loop
      res = await fetch(
        `${testConfig.server}/burntransfer/${burnId}`,
      );
      assert.strictEqual(res.status, 200);
      // eslint-disable-next-line no-await-in-loop
      encStatus = (await res.json()).status;
    }
    res = await fetch(
      `${testConfig.server}/burncontent/${burnId}/0x${pubKey}`,
    );
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.exclusivecontents.length, 3);
    const re = new RegExp(`^.*/exclusive/${editionId}/${newRank}/0x${pubKey}/.*`);
    body.exclusivecontents.forEach((content) => {
      assert.match(content.url, /^http.*/, 'Starts with http.');
      assert.match(
        content.url,
        re,
        `URL form exclusive/burn/pubKey ${content.url}`,
      );
      if (content.type === 'image') {
        assert.match(content.url, /.*ladyk-v0-full.jpg$/);
        assert.strictEqual(content.size, 1153442);
      } else if (content.type === 'video') {
        assert.match(content.url, /.*ladyk-peint.mp4$/);
        assert.strictEqual(content.size, 12497015);
      } else if (content.type === 'certificate') {
        const recert = new RegExp(`^.*${newRank}-certificat-authent.pdf$`);
        assert.match(content.url, recert);
        assert.strictEqual(content.size, 98808);
      }
    });
    let [rows] = await sql.query(`SELECT * FROM burn WHERE nft_id=${burnId}`);
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].device_name, 'iPhone de Gerard');
    const wbPubKey = Buffer.from(body.wbpubkey.slice(2), 'hex');
    const secret = ecdh.computeSecret(wbPubKey);
    const iv = Buffer.from(body.iv.slice(2), 'hex');
    const hashOrigF = await hashfile(
      `${config.asset.folder}/private/2/ladyk-v0-full.jpg`,
    );
    let fileName = path.join(
      config.asset.folder,
      'exclusive',
      editionId.toString(),
      newRank.toString(),
      `0x${pubKey}`,
      'ladyk-v0-full.jpg',
    );
    let input = fs.createReadStream(fileName);
    let tmpFile = path.join(config.asset.folder, 'tmp');
    let output = fs.createWriteStream(tmpFile);
    let decipher = crypto.createDecipheriv('aes-256-cbc', secret, iv);
    await pipeline(input, decipher, output);
    let hashAfterDec = await hashfile(tmpFile);
    await fs.promises.unlink(tmpFile);
    assert.strictEqual(hashAfterDec, hashOrigF);
    // Now unhost it...
    res = await fetch(
      `${testConfig.server}/burntransfer/${burnId}`,
      { method: 'delete', headers: { Authorization: ownerLogin.authHeader } },
    );
    encStatus = '';
    while (encStatus !== 'accessible') {
      // eslint-disable-next-line no-await-in-loop
      res = await fetch(
        `${testConfig.server}/burntransfer/${burnId}`,
      );
      assert.strictEqual(res.status, 200);
      // eslint-disable-next-line no-await-in-loop
      encStatus = (await res.json()).status;
    }
    fileName = path.join(
      config.asset.folder,
      'exclusive',
      editionId.toString(),
      newRank.toString(),
      `0x${wbPubKey.toString('hex')}`,
      'ladyk-v0-full.jpg',
    );
    input = fs.createReadStream(fileName);
    tmpFile = path.join(config.asset.folder, 'tmp');
    output = fs.createWriteStream(tmpFile);
    [rows] = await sql.query(`SELECT iv FROM burn WHERE nft_id=${burnId}`);
    assert.strictEqual(rows.length, 1);
    // After unhosting, files are encrypted with WB key-pair
    const wbECDH = crypto.createECDH(CURVE).setPrivateKey(
      config.asset.private_key_hex,
      'hex',
    );
    const wbSecret = wbECDH.computeSecret(wbPubKey, 'hex');
    decipher = crypto.createDecipheriv('aes-256-cbc', wbSecret, rows[0].iv);
    await pipeline(input, decipher, output);
    hashAfterDec = await hashfile(tmpFile);
    await fs.promises.unlink(tmpFile);
    assert.strictEqual(hashAfterDec, hashOrigF);
  }).timeout(4000);

  it('get nonce and send it', async () => {
    let res = await fetch(
      `${testConfig.server}/burntransfer/${editionId}/${newRank}`,
      { method: 'put', headers: { Authorization: ownerLogin.authHeader } },
    );
    assert.strictEqual(res.status, 200);
    let body = await res.json();
    assert.strictEqual(body.status, undefined);
    const nonce = body.hostnonce;
    const signed = await contract.signWithEOA(nonce, ownerLogin.account);
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const appSecret = Buffer.from(config.app.secret_b64, 'base64');
    const appIV = crypto.randomBytes(16);
    const now = Math.round(Date.now() / 1000).toString();
    const cipher = crypto.createCipheriv('aes-256-cbc', appSecret, appIV);
    const appToken = Buffer.concat(
      [appIV, cipher.update(now), cipher.final()],
    ).toString('base64');
    res = await fetch(`${testConfig.server}/burnhost`, {
      method: 'put',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer wbr=${appToken}`,
      },
      body: JSON.stringify({
        signednonce: `${nonce}-${signed}`,
        publickey: `0x${pubKey}`,
        devicename: 'iPhone de Gerard',
      }),
    });
    assert.strictEqual(res.status, 200);
    const burnInfo = await res.json();
    assert.strictEqual(burnInfo.editions[0].id, editionId);
    assert.strictEqual(burnInfo.editions[0].burns[0].rank, newRank);
    const imgRE = new RegExp(`http.*/img/edition/${editionId}-app.webp`);
    assert.match(burnInfo.editions[0].img, imgRE);
    res = await fetch(
      `${testConfig.server}/burncontent/${editionId}/${newRank}/0x${pubKey}`,
    );
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.exclusivecontents.length, 3);
    assert.strictEqual(
      body.exclusivecontents[0].status,
      'encryption-in-progress',
    );
    let encStatus = '';
    while (encStatus !== 'accessible') {
      // eslint-disable-next-line no-await-in-loop
      res = await fetch(
        `${testConfig.server}/burntransfer/${editionId}/${newRank}`,
      );
      assert.strictEqual(res.status, 200);
      // eslint-disable-next-line no-await-in-loop
      encStatus = (await res.json()).status;
    }
    res = await fetch(
      `${testConfig.server}/burncontent/${editionId}/${newRank}/0x${pubKey}`,
    );
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.exclusivecontents.length, 3);
    const re = new RegExp(`^.*/exclusive/${editionId}/${newRank}/0x${pubKey}/.*`);
    body.exclusivecontents.forEach((content) => {
      assert.match(content.url, /^http.*/, 'Starts with http.');
      assert.match(
        content.url,
        re,
        `URL form exclusive/burn/pubKey ${content.url}`,
      );
      if (content.type === 'image') {
        assert.match(content.url, /.*ladyk-v0-full.jpg$/);
        assert.strictEqual(content.size, 1153442);
      } else if (content.type === 'video') {
        assert.match(content.url, /.*ladyk-peint.mp4$/);
        assert.strictEqual(content.size, 12497015);
      } else if (content.type === 'certificate') {
        const recert = new RegExp(`^.*${newRank}-certificat-authent.pdf$`);
        assert.match(content.url, recert);
        assert.strictEqual(content.size, 98808);
      }
    });
    let [rows] = await sql.query(`SELECT * FROM burn WHERE nft_id=${burnId}`);
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].device_name, 'iPhone de Gerard');
    const wbPubKey = Buffer.from(body.wbpubkey.slice(2), 'hex');
    const secret = ecdh.computeSecret(wbPubKey);
    const iv = Buffer.from(body.iv.slice(2), 'hex');
    const hashOrigF = await hashfile(
      `${config.asset.folder}/private/2/ladyk-v0-full.jpg`,
    );
    let fileName = path.join(
      config.asset.folder,
      'exclusive',
      editionId.toString(),
      newRank.toString(),
      `0x${pubKey}`,
      'ladyk-v0-full.jpg',
    );
    let input = fs.createReadStream(fileName);
    let tmpFile = path.join(config.asset.folder, 'tmp');
    let output = fs.createWriteStream(tmpFile);
    let decipher = crypto.createDecipheriv('aes-256-cbc', secret, iv);
    await pipeline(input, decipher, output);
    let hashAfterDec = await hashfile(tmpFile);
    await fs.promises.unlink(tmpFile);
    assert.strictEqual(hashAfterDec, hashOrigF);
    // Now unhost it...
    res = await fetch(
      `${testConfig.server}/burntransfer/${editionId}/${newRank}`,
      { method: 'delete', headers: { Authorization: ownerLogin.authHeader } },
    );
    encStatus = '';
    while (encStatus !== 'accessible') {
      // eslint-disable-next-line no-await-in-loop
      res = await fetch(
        `${testConfig.server}/burntransfer/${editionId}/${newRank}`,
      );
      assert.strictEqual(res.status, 200);
      // eslint-disable-next-line no-await-in-loop
      encStatus = (await res.json()).status;
    }
    fileName = path.join(
      config.asset.folder,
      'exclusive',
      editionId.toString(),
      newRank.toString(),
      `0x${wbPubKey.toString('hex')}`,
      'ladyk-v0-full.jpg',
    );
    input = fs.createReadStream(fileName);
    tmpFile = path.join(config.asset.folder, 'tmp');
    output = fs.createWriteStream(tmpFile);
    [rows] = await sql.query(`SELECT iv FROM burn WHERE nft_id=${burnId}`);
    assert.strictEqual(rows.length, 1);
    // After unhosting, files are encrypted with WB key-pair
    const wbECDH = crypto.createECDH(CURVE).setPrivateKey(
      config.asset.private_key_hex,
      'hex',
    );
    const wbSecret = wbECDH.computeSecret(wbPubKey, 'hex');
    decipher = crypto.createDecipheriv('aes-256-cbc', wbSecret, rows[0].iv);
    await pipeline(input, decipher, output);
    hashAfterDec = await hashfile(tmpFile);
    await fs.promises.unlink(tmpFile);
    assert.strictEqual(hashAfterDec, hashOrigF);
  }).timeout(4000);

  it('default devicename in french - DEPRECATED death@3.0.0', async () => {
    let res = await fetch(
      `${testConfig.server}/burntransfer/${burnId}`,
      { method: 'put', headers: { Authorization: ownerLogin.authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    const nonce = body.hostnonce;
    const signed = await contract.signWithEOA(nonce, ownerLogin.account);
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const appSecret = Buffer.from(config.app.secret_b64, 'base64');
    const appIV = crypto.randomBytes(16);
    const now = Math.round(Date.now() / 1000).toString();
    const cipher = crypto.createCipheriv('aes-256-cbc', appSecret, appIV);
    const appToken = Buffer.concat(
      [appIV, cipher.update(now), cipher.final()],
    ).toString('base64');
    res = await fetch(`${testConfig.server}/burnhost/${burnId}`, {
      method: 'put',
      headers: {
        'Content-Type': 'application/json',
        'Accept-Language': 'fr',
        Authorization: `Bearer wbr=${appToken}`,
      },
      body: JSON.stringify({
        signednonce: `${nonce}-${signed}`,
        publickey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 200);
    const [rows] = await sql.query(`SELECT * FROM burn WHERE nft_id=${burnId}`);
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].device_name, 'Inconnu');
  });

  it('default devicename in french', async () => {
    let res = await fetch(
      `${testConfig.server}/burntransfer/${editionId}/${newRank}`,
      { method: 'put', headers: { Authorization: ownerLogin.authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    const nonce = body.hostnonce;
    const signed = await contract.signWithEOA(nonce, ownerLogin.account);
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const appSecret = Buffer.from(config.app.secret_b64, 'base64');
    const appIV = crypto.randomBytes(16);
    const now = Math.round(Date.now() / 1000).toString();
    const cipher = crypto.createCipheriv('aes-256-cbc', appSecret, appIV);
    const appToken = Buffer.concat(
      [appIV, cipher.update(now), cipher.final()],
    ).toString('base64');
    res = { status: 409 };
    // while encryption still in progress
    while (res.status === 409) {
      // eslint-disable-next-line no-await-in-loop
      res = await fetch(`${testConfig.server}/burnhost`, {
        method: 'put',
        headers: {
          'Content-Type': 'application/json',
          'Accept-Language': 'fr',
          Authorization: `Bearer wbr=${appToken}`,
        },
        body: JSON.stringify({
          signednonce: `${nonce}-${signed}`,
          publickey: `0x${pubKey}`,
        }),
      });
    }
    assert.strictEqual(res.status, 200);
    const [rows] = await sql.query(`SELECT * FROM burn WHERE nft_id=${burnId}`);
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].device_name, 'Inconnu');
  });

  it('Not signed by owner should work', async () => {
    // Need a new one because the firt one is being encrypted.
    const {
      newRank: newRank2,
      editionId: editionId2,
    } = await createBurnForAccount(ownerLogin.accountAddr);
    let res = await fetch(
      `${testConfig.server}/burntransfer/${editionId2}/${newRank2}`,
      { method: 'put', headers: { Authorization: ownerLogin.authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    const nonce = body.hostnonce;
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const appSecret = Buffer.from(config.app.secret_b64, 'base64');
    const appIV = crypto.randomBytes(16);
    const now = Math.round(Date.now() / 1000).toString();
    const cipher = crypto.createCipheriv('aes-256-cbc', appSecret, appIV);
    const appToken = Buffer.concat(
      [appIV, cipher.update(now), cipher.final()],
    ).toString('base64');
    res = await fetch(`${testConfig.server}/burnhost`, {
      method: 'put',
      headers: {
        'Content-Type': 'application/json',
        'Accept-Language': 'fr',
        Authorization: `Bearer wbr=${appToken}`,
      },
      body: JSON.stringify({
        signednonce: `${nonce}-`,
        publickey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 200);
  }).timeout(4000);
});
