const assert = require('assert');
const chai = require('chai');
const crypto = require('crypto');
const chaiHttp = require('chai-http');
const {execSync} = require('child_process');
chai.use(chaiHttp);

const web3 = require('../../utils/web3');
const config = require('../../config');

const { banksyBurn } = require('../helpers/data');
const login = require('../helpers/login');
const hashfile = require('../helpers/hashfile');
const testConfig = require('../config');

describe('Call Transfer then host', () => {
  describe('normal case', () => {
    it('get nonce and send it', async () => {
      const account = (await web3.eth.getAccounts())[0];
      
      const {id, authHeader} = await login(account);
      let res = await chai.request(testConfig.server)
                          .put(`/burntransfer/${banksyBurn}`)
                          .set('Authorization', authHeader);
      assert.equal(res.statusCode, 200);
      assert.ok(res.body.hostnonce.startsWith('0x'));
      const nonce = res.body.hostnonce;
      const signed = await web3.eth.sign(nonce, account);
      const ecdh = crypto.createECDH('secp256k1');
      const pubKey = ecdh.generateKeys('hex');
      res = await chai.request(testConfig.server)
          .put(`/burnhost/${banksyBurn}`)
          .send({
            signednonce: nonce + '-' + signed,
            publicKey: '0x' + pubKey,
          });
      assert.equal(res.statusCode, 200);
      let encStatus = '';
      while (encStatus !== 'accessible') {
        res = await chai.request(testConfig.server)
            .get(`/burntransfer/${banksyBurn}`);
        assert.equal(res.statusCode, 200);
        encStatus = res.body.status;
      }
      // This is not cheating : just getting the WB pub key.
      const wbPubKey = crypto.createECDH('secp256k1')
          .setPrivateKey(config.asset.private_key_hex, 'hex').getPublicKey();
      const secret = ecdh.computeSecret(wbPubKey);
      const md5Orig = execSync(
        `cat ${config.asset.folder}/balloon.jpg | md5sum`,
      );
      const md5EncAfterDec = execSync(
        `openssl enc -aes256 -d -iter 1000 -k ${secret.toString('hex')} -in \
           ${config.asset.folder}/${banksyBurn}.jpg | md5sum`,
      );
      assert.equal(md5EncAfterDec.toString(), md5Orig.toString());
    });
  });
});
