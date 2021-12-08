import assert from 'assert';
import { execSync } from 'child_process';
import crypto from 'crypto';
import path from 'path';
import fetch from 'node-fetch';

import web3 from '../../utils/web3.js';
import sql from '../../utils/db.js';
import config from '../../config.js';

import data from '../helpers/data.js';
import login from '../helpers/login.js';
import testConfig from '../config.js';

describe('Call Transfer then host', () => {
  it('get nonce and send it', async () => {
    await sql.query(
      `UPDATE burn SET public_key=NULL WHERE nft_id=${data.banksyBurn}`,
    );
    const account = (await web3.eth.getAccounts())[0];
    const { id, authHeader } = await login(account);
    // Collector 1 is not always in dev blockchain, so we force it temporarily
    await sql.query(
      `UPDATE burn SET owner_id=? WHERE nft_id=${data.banksyBurn}`,
      [id],
    );
    let res = await fetch(
      `${testConfig.server}/burntransfer/${data.banksyBurn}`,
      { method: 'put', headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    let body = await res.json();
    assert.ok(body.hostnonce.startsWith('0x'));
    assert.strictEqual(body.status, undefined);
    const nonce = body.hostnonce;
    const signed = await web3.eth.sign(nonce, account);
    const ecdh = crypto.createECDH('secp256k1');
    const pubKey = ecdh.generateKeys('hex');
    res = await fetch(`${testConfig.server}/burnhost/${data.banksyBurn}`, {
      method: 'put',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        signednonce: `${nonce}-${signed}`,
        publicKey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 200);
    let encStatus = '';
    while (encStatus !== 'accessible') {
      // eslint-disable-next-line no-await-in-loop
      res = await fetch(
        `${testConfig.server}/burntransfer/${data.banksyBurn}`,
      );
      assert.strictEqual(res.status, 200);
      // eslint-disable-next-line no-await-in-loop
      encStatus = (await res.json()).status;
    }
    // This is not cheating : just getting the WB pub key.
    const wbPubKey = crypto.createECDH('secp256k1').setPrivateKey(
      config.asset.private_key_hex,
      'hex',
    ).getPublicKey();
    const secret = ecdh.computeSecret(wbPubKey).toString('hex');
    const md5Orig = execSync(
      `cat ${config.asset.folder}/private/1/balloon.jpg | md5sum`,
    );
    const fileName = path.join(
      config.asset.folder, 'exclusive', data.banksyBurn,
      `0x${pubKey}`, 'balloon.jpg',
    );
    const md5EncAfterDec = execSync(
      `openssl enc -aes256 -d -iter 1000 -k ${secret} -in ${fileName} | md5sum`,
    );
    assert.strictEqual(md5EncAfterDec.toString(), md5Orig.toString());
    res = await fetch(
      `${testConfig.server}/burncontent/${data.banksyBurn}/0x${pubKey}`,
    );
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.length, 2);
    const re = new RegExp(`^.*/exclusive/${data.banksyBurn}/0x${pubKey}/.*`);
    body.forEach((content) => {
      assert.match(content.url, /^http.*/, 'Starts with http.');
      assert.match(
        content.url,
        re,
        `URL form exclusive/burn/pubKey ${content.url}`,
      );
      if (content.type === 'image') {
        assert.match(content.url, /.*balloon.jpg$/);
      } else if (content.type === 'video') {
        assert.match(content.url, /.*shred-balloon.mp4$/);
      }
    });
    // Put stuff back in place
    await sql.query(
      `UPDATE burn SET owner_id=NULL WHERE nft_id=${data.banksyBurn}`,
    );
  });
});
