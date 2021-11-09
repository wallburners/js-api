'use strict';

const assert = require('assert');
const chai = require('chai');
const chaiHttp = require('chai-http');
chai.use(chaiHttp);

const login = require('../helpers/login');

const config = require('../../config');

const testConf = require('../config');


describe('Collector', () => {
  describe('Get public info', () => {
    it('gets info for collector 1 wihtout being logged', async () => {
      const res = await chai.request(testConf.server).get('/collector/1');
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.id, 1);
      assert.strictEqual(res.body.name, 'Antoine');
      assert.strictEqual(res.body.email, undefined);
    });
    it('gets french version for collector 1', async () => {
      const res = await chai.request(testConf.server).get('/collector/1')
                            .set('Accept-Language', 'fr');
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.id, 1);
      assert.strictEqual(res.body.name, 'Antoine');
      assert.strictEqual(res.body.description,
                         'Geek repenti mais pas totalement');
    });
    it('gets not-available language description  - collector 1', async () => {
      const res = await chai.request(testConf.server).get('/collector/1')
                            .set('Accept-Language', 'ru');
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.id, 1);
      assert.strictEqual(res.body.description,
               'Highly-available, fault-tolerant low-latency technology exec');
    });
  });
  describe('Get personal info', () => {
    it('gets info for collector being logged as himself', async () => {
      const {id, authHeader} = await login();
      const res = await chai.request(testConf.server)
                            .get(`/collector/${id}`)
                            .set('Authorization', authHeader);
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.id, id);
      assert.strictEqual(res.body.email, `anon${id}@wallburners.art`);
    });
  });
});

after(() => {
  require('../../utils/db').end();
});
