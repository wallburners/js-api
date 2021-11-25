const assert = require('assert');
const { execSync } = require('child_process');
const crypto = require('crypto');
const path = require('path');
const chaiHttp = require('chai-http');
const chai = require('chai');

chai.use(chaiHttp);

const web3 = require('../../utils/web3');
const sql = require('../../utils/db');
const config = require('../../config');

const { banksyBurn } = require('../helpers/data');
const login = require('../helpers/login');
const testConfig = require('../config');

describe('Call Transfer then host', () => {
  it('get nonce and send it', async () => {
    await sql.query(
      `UPDATE burn SET public_key=NULL WHERE nft_id=${banksyBurn}`,
    );
    const account = (await web3.eth.getAccounts())[0];
    const { authHeader } = await login(account);
    let res = await chai.request(testConfig.server).put(
      `/burntransfer/${banksyBurn}`,
    ).set('Authorization', authHeader);
    assert.strictEqual(res.statusCode, 200);
    assert.ok(res.body.hostnonce.startsWith('0x'));
    const nonce = res.body.hostnonce;
    const signed = await web3.eth.sign(nonce, account);
    const ecdh = crypto.createECDH('secp256k1');
    const pubKey = ecdh.generateKeys('hex');
    res = await chai.request(testConfig.server).put(
      `/burnhost/${banksyBurn}`,
    ).send({ signednonce: `${nonce}-${signed}`, publicKey: `0x${pubKey}` });
    assert.strictEqual(res.statusCode, 200);
    let encStatus = '';
    while (encStatus !== 'accessible') {
      // eslint-disable-next-line no-await-in-loop
      res = await chai.request(testConfig.server).get(
        `/burntransfer/${banksyBurn}`,
      );
      assert.strictEqual(res.statusCode, 200);
      encStatus = res.body.status;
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
      config.asset.folder, 'exclusive', banksyBurn,
      `0x${pubKey}`, 'balloon.jpg',
    );
    const md5EncAfterDec = execSync(
      `openssl enc -aes256 -d -iter 1000 -k ${secret} -in ${fileName} | md5sum`,
    );
    assert.strictEqual(md5EncAfterDec.toString(), md5Orig.toString());
    res = await chai.request(testConfig.server).get(
      `/burncontent/${banksyBurn}/0x${pubKey}`,
    );
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.length, 2);
    const re = new RegExp(`^.*/exclusive/${banksyBurn}/0x${pubKey}/.*`);
    res.body.forEach((content) => {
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
  });
});
