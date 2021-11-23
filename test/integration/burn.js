const assert = require('assert');
const chai = require('chai');
const chaiHttp = require('chai-http');

chai.use(chaiHttp);

const data = require('../helpers/data');

const testConf = require('../config');

describe('Burn', () => {
  describe('Get public info', () => {
    it('gets info for Banksy burn wihtout being logged', async () => {
      const res = await chai.request(testConf.server)
        .get(`/burn/${data.banksyEdition}/${data.banksyRank}`);
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.name, 'Girl with Balloon');
    });
  });
});
