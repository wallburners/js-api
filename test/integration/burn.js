const assert = require('assert');
const chai = require('chai');
const chaiHttp = require('chai-http');
chai.use(chaiHttp);

const config = require('../../config');

const web3 = require('../../utils/web3');

const data = require('../helpers/data');

const testConf = require('../config');

const banksyEditionHex =
  web3.utils.padLeft(web3.utils.numberToHex(data.banksyEdition), 16);
const banksyRankHex =
  web3.utils.padLeft(web3.utils.numberToHex(data.banksyRank), 8);

describe('Burn', () => {
  describe('Get public info', () => {
    it('gets info for Banksy burn wihtout being logged', async () => {
      const res = await chai.request(testConf.server)
        .get(`/burn/${banksyEditionHex}/${banksyRankHex}`);
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.name, 'Girl with Balloon');
    });
  });
});
