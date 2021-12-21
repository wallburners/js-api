import assert from 'assert';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import fetch from 'node-fetch';
import { pipeline } from 'stream/promises';

import web3 from '../../utils/web3.js';
import config from '../../config.js';

import login from '../helpers/login.js';
import hashfile from '../helpers/hashfile.js';
import createBurnForAccount from '../helpers/createBurnForAccount.js';
import testConfig from '../config.js';

describe('Call Transfer then host', () => {
  it('get nonce and send it', async () => {
    const [owner] = await web3.eth.getAccounts();
    const burnId = (await createBurnForAccount(owner)).tokenId;
    const ownerLogin = await login(owner);
    let res = await fetch(
      `${testConfig.server}/burntransfer/${burnId}`,
      { method: 'put', headers: { Authorization: ownerLogin.authHeader } },
    );
    assert.strictEqual(res.status, 200);
    let body = await res.json();
    assert.ok(body.hostnonce.startsWith('0x'));
    assert.strictEqual(body.status, undefined);
    const nonce = body.hostnonce;
    const signed = await web3.eth.sign(nonce, owner);
    const ecdh = crypto.createECDH('secp256k1');
    const pubKey = ecdh.generateKeys('hex');
    res = await fetch(`${testConfig.server}/burnhost/${burnId}`, {
      method: 'put',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        signednonce: `${nonce}-${signed}`,
        publickey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 200);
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
    assert.strictEqual(body.exclusivecontents.length, 2);
    const re = new RegExp(`^.*/exclusive/${burnId}/0x${pubKey}/.*`);
    body.exclusivecontents.forEach((content) => {
      assert.match(content.url, /^http.*/, 'Starts with http.');
      assert.match(
        content.url,
        re,
        `URL form exclusive/burn/pubKey ${content.url}`,
      );
      if (content.type === 'image') {
        assert.match(content.url, /.*ladyk-v0-full.jpg$/);
      } else if (content.type === 'video') {
        assert.match(content.url, /.*ladyk-peint.mp4$/);
      }
    });
    // This is not cheating : just getting the WB pub key.
    const wbPubKey = crypto.createECDH('secp256k1').setPrivateKey(
      config.asset.private_key_hex,
      'hex',
    ).getPublicKey();
    const secret = ecdh.computeSecret(wbPubKey);
    const iv = Buffer.from(body.iv.slice(2), 'hex');
    const hashOrigF = await hashfile(
      `${config.asset.folder}/private/2/ladyk-v0-full.jpg`,
    );
    const fileName = path.join(
      config.asset.folder, 'exclusive', burnId,
      `0x${pubKey}`, 'ladyk-v0-full.jpg',
    );
    const input = fs.createReadStream(fileName);
    const tmpFile = path.join(config.asset.folder, 'tmp');
    const output = fs.createWriteStream(tmpFile);
    const decipher = crypto.createDecipheriv('aes-256-cbc', secret, iv);
    await pipeline(input, decipher, output);
    const hashAfterDec = await hashfile(tmpFile);
    await fs.promises.unlink(tmpFile);
    assert.strictEqual(hashAfterDec, hashOrigF);
  }).timeout(3000);
});
