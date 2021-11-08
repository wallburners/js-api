'use strict';

const assert = require('assert');
const chai = require('chai');
const chaiHttp = require('chai-http');
const web3 = require('../../utils/web3');
const config = require('../../config');

const testConf = require('../config');
const {ensureWalletCollector} = require('../helpers/setupAccount');

chai.use(chaiHttp);

describe('login and authorization headers', () => {
  describe('basic case', () => {
    it('get challenge and sign it', async () => {
      let res = await chai.request(testConf.server)
          .get('/login');
      assert.equal(res.statusCode, 401);
      const authenticateHdr = res.headers['www-authenticate'];
      const bearerStart = 'Bearer realm="wbr", challenge="';
      assert.ok(authenticateHdr.startsWith(bearerStart));
      const account = (await web3.eth.getAccounts())[0];
      const collectorId = await ensureWalletCollector(account);
      const challenge = authenticateHdr.slice(bearerStart.length, -1);
      const signed = await web3.eth.sign(challenge, account);
      res = await chai.request(testConf.server)
          .get('/login')
          .set('Authorization', 'Bearer wbr.' + challenge + '.' + signed);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.level, 'strong');
      assert.equal(res.body.collectorId, collectorId);
    });
  });
});

after(() => {
  require('../../utils/db').end();
});
