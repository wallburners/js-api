import assert from 'assert';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { pipeline } from 'stream/promises';

import sql from '../../utils/db.js';
import cipher from '../../utils/cipher.js';

import burnSvc from '../../services/BurnService.js';
import assetSvc from '../../services/AssetService.js';

import createBurn from '../helpers/createBurn.js';
import hashfile from '../helpers/hashfile.js';
import { newLoggedInPwdAccount } from '../helpers/login.js';

import config from '../../config.js';

import testConfig from '../config.js';

const { id: collectorId, authHeader } = await newLoggedInPwdAccount();
const CURVE = 'prime256v1';

describe('Purchase a burn in fiat and host it on the app', () => {
  it('create burn and buy it in fiat', async () => {
    const { editionId, ranks: [rank] } = await createBurn();
    const src = path.join(config.asset.folder, 'private', '1', 'balloon.jpg');
    await assetSvc.setAsset(
      editionId,
      'balloon',
      fs.createReadStream(src),
      undefined,
      undefined,
      undefined,
      true,
    );
    // .01 ETH
    await burnSvc.onSale(editionId, 1, '10000000000000000', null, null);
    let res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const {
      eurocentprice,
      purchasetoken,
    } = await res.json();
    res = await fetch(`${testConfig.server}/purchase/square/payment`, {
      method: 'POST',
      body: JSON.stringify({
        eurocentprice,
        sourceid: 'cnon:card-nonce-ok',
        purchasetoken,
      }),
      headers: {
        Authorization: authHeader,
        'Content-type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    res = await fetch(`${testConfig.server}/burntransfer/${editionId}/${rank}`, {
      method: 'PUT',
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    const { hostnonce } = await res.json();
    //  Key generated on device.
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    //  Token generated on device to authentify it's the app talking to
    // backend.
    const appSecret = Buffer.from(config.app.secret_b64, 'base64');
    const appIV = crypto.randomBytes(16);
    const now = Math.round(Date.now() / 1000).toString();
    const ciph = crypto.createCipheriv('aes-256-cbc', appSecret, appIV);
    const appToken = Buffer.concat(
      [appIV, ciph.update(now), ciph.final()],
    ).toString('base64');
    res = await fetch(`${testConfig.server}/burnhost`, {
      method: 'put',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer wbr=${appToken}`,
      },
      body: JSON.stringify({
        signednonce: `${hostnonce}-`,
        publickey: `0x${pubKey}`,
        devicename: 'iPhone de Gerard',
      }),
    });
    assert.strictEqual(res.status, 200);
    const burnInfo = await res.json();
    assert.strictEqual(burnInfo.editions[0].id, editionId);
    assert.strictEqual(burnInfo.editions[0].burns[0].rank, rank);
    assert.strictEqual(res.status, 200);
    let encStatus = '';
    while (encStatus !== 'accessible') {
      // eslint-disable-next-line no-await-in-loop
      res = await fetch(
        `${testConfig.server}/burntransfer/${editionId}/${rank}`,
      );
      assert.strictEqual(res.status, 200);
      // eslint-disable-next-line no-await-in-loop
      encStatus = (await res.json()).status;
    }
    res = await fetch(
      `${testConfig.server}/burncontent/${editionId}/${rank}/0x${pubKey}`,
    );
    assert.strictEqual(res.status, 200);
    const { exclusivecontents, wbpubkey, iv } = await res.json();
    assert.strictEqual(exclusivecontents.length, 1);
    const [{ type }] = exclusivecontents;
    assert.strictEqual(type, 'default-img');
    const wbPubKey = Buffer.from(wbpubkey.slice(2), 'hex');
    const secret = ecdh.computeSecret(wbPubKey);
    const ivB = Buffer.from(iv.slice(2), 'hex');
    const hashOrigF = await hashfile(
      `${config.asset.folder}/private/1/balloon.jpg`,
    );
    const fileName = path.join(
      config.asset.folder,
      'exclusive',
      editionId.toString(),
      rank.toString(),
      `0x${pubKey}`,
      'balloon.jpg',
    );
    const input = fs.createReadStream(fileName);
    const tmpFile = path.join(config.asset.folder, 'tmp');
    const output = fs.createWriteStream(tmpFile);
    const decipher = crypto.createDecipheriv('aes-256-cbc', secret, ivB);
    await pipeline(input, decipher, output);
    const hashAfterDec = await hashfile(tmpFile);
    await fs.promises.unlink(tmpFile);
    assert.strictEqual(hashAfterDec, hashOrigF);
    const [[row]] = await sql.query(
      'SELECT * FROM burn WHERE edition_id=? AND rank=?',
      [editionId, rank],
    );
    assert.strictEqual(row.device_name, 'iPhone de Gerard');
  }).timeout(5000);

  it('Cannot transfer non-owned burn', async () => {
    const { editionId, ranks: [rank] } = await createBurn();
    const src = path.join(config.asset.folder, 'private', '1', 'balloon.jpg');
    await assetSvc.setAsset(
      editionId,
      'balloon',
      fs.createReadStream(src),
      undefined,
      undefined,
      undefined,
      true,
    );
    let res = await fetch(
      `${testConfig.server}/burntransfer/${editionId}/${rank}`,
      { method: 'PUT', headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 403);
    res = await fetch(
      `${testConfig.server}/burntransfer/${editionId}/${rank}`,
      { method: 'PUT' },
    );
    assert.strictEqual(res.status, 401);
  });

  it('Transfer non-minted burn requires strong auth', async () => {
    const { editionId, ranks: [rank] } = await createBurn();
    // An expired authentication header
    const genTime = Date.now() - 3600 * 1000;
    const secret = Buffer.from(config.auth.secret_b64, 'base64');
    const encrypted = cipher.crypt([genTime, collectorId].join('-'), secret);
    const header = `Bearer wbs.${encrypted}`;
    const res = await fetch(
      `${testConfig.server}/burntransfer/${editionId}/${rank}`,
      { method: 'PUT', headers: { Authorization: header } },
    );
    assert.strictEqual(res.status, 401);
    const [{ error }] = await res.json();
    assert.match(error, /strong authentication/);
  });

  it('Transfer, sell, host => host fails', async () => {
    const { editionId, ranks: [rank] } = await createBurn();
    const src = path.join(config.asset.folder, 'private', '1', 'balloon.jpg');
    await assetSvc.setAsset(
      editionId,
      'balloon',
      fs.createReadStream(src),
      undefined,
      undefined,
      undefined,
      true,
    );
    // .01 ETH
    await burnSvc.onSale(editionId, 1, '10000000000000000', null, null);
    let res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const {
      eurocentprice,
      purchasetoken,
    } = await res.json();
    res = await fetch(`${testConfig.server}/purchase/square/payment`, {
      method: 'POST',
      body: JSON.stringify({
        eurocentprice,
        sourceid: 'cnon:card-nonce-ok',
        purchasetoken,
      }),
      headers: {
        Authorization: authHeader,
        'Content-type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    res = await fetch(
      `${testConfig.server}/burntransfer/${editionId}/${rank}`,
      { method: 'PUT', headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const { id: buyerId2 } = await newLoggedInPwdAccount();
    const { hostnonce } = await res.json();
    // Transfer burn to someone else
    await sql.query(
      'UPDATE burn SET owner_id=? WHERE edition_id=? AND rank=?',
      [buyerId2, editionId, rank],
    );
    //  Key generated on device.
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    //  Token generated on device to authentify it's the app talking to
    // backend.
    const appSecret = Buffer.from(config.app.secret_b64, 'base64');
    const appIV = crypto.randomBytes(16);
    const now = Math.round(Date.now() / 1000).toString();
    const ciph = crypto.createCipheriv('aes-256-cbc', appSecret, appIV);
    const appToken = Buffer.concat(
      [appIV, ciph.update(now), ciph.final()],
    ).toString('base64');
    res = await fetch(`${testConfig.server}/burnhost`, {
      method: 'put',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer wbr=${appToken}`,
      },
      body: JSON.stringify({
        signednonce: `${hostnonce}-`,
        publickey: `0x${pubKey}`,
        devicename: 'iPhone de Gerard',
      }),
    });
    assert.strictEqual(res.status, 403);
  }).timeout(4500);
});
