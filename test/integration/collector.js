const assert = require('assert');
const chai = require('chai');
const chaiHttp = require('chai-http');
chai.use(chaiHttp);

const web3 = require('../../utils/web3');
const sql = require('../../utils/db');

const config = require('../../config');

const login = require('../helpers/login');
const rowCount = require('../helpers/rowCount');
const hashfile = require('../helpers/hashfile');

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
      const account = (await web3.eth.getAccounts())[0];
      const {id, authHeader} = await login(account);
      const res = await chai.request(testConf.server)
                            .get(`/collector/${id}`)
                            .set('Authorization', authHeader);
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.id, id);
      assert.strictEqual(res.body.email, `anon${id}@wallburners.art`);
    });
  });
  describe('Create collector info', () => {
    it('attempts to login and use credential to create collector', async () => {
      let res = await chai.request(testConf.server).get('/login');
      const authenticateHdr = res.headers['www-authenticate'];
      const bearerStart = 'Bearer realm="wbr", challenge="';
      const account = web3.eth.accounts.create();
      const challenge = authenticateHdr.slice(bearerStart.length, -1);
      const signed = account.sign(challenge);
      const authHeader = `Bearer wbr.${challenge}.${signed.signature}`;
      const cntB = await rowCount('collector');
      const name = `I am ${account.address}`;
      const description = `I am new to this.`;
      const email = `${account.address}@wallburners.art`;
      res = await chai.request(testConf.server).post(`/collector`)
                      .set('Authorization', authHeader)
                      .send({ name: name, description: description,
                        email: email,
                      });
      assert.strictEqual(res.statusCode, 200);
      const cntA = await rowCount('collector');
      assert.strictEqual(cntA, cntB + 1);
      assert.strictEqual(res.body.name, name);
      assert.strictEqual(res.body.email, email);
      assert.strictEqual(res.body.description, description);
    });
  });
  describe('Update collector info', () => {
    it('logs in, gets collector info and updates it', async () => {
      const {id, authHeader} = await login((await web3.eth.getAccounts())[0]);
      let res = await chai.request(testConf.server)
                          .get(`/collector/${id}`)
                          .set('Authorization', authHeader);
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.id, id);
      const original = res.body;
      res = await chai.request(testConf.server).patch(`/collector/${id}`)
                      .set('Authorization', authHeader)
                      .send({email: 'admin@wallburners.art',
                             name: 'Antoine Bonavita',});
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.email, 'admin@wallburners.art');
      assert.strictEqual(res.body.name, 'Antoine Bonavita');
      res = await chai.request(testConf.server).patch(`/collector/${id}`)
                      .set('Authorization', authHeader)
                      .send({email: original.email,
                             name: original.name,});
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.email, original.email);
    });

    it('logs in and updates avatar', async () => {
      const {id, authHeader} = await login((await web3.eth.getAccounts())[0]);
      let res = await chai.request(testConf.server).put(`/collector/${id}`)
        .set('Authorization', authHeader)
        .set('Content-Type', 'image/png')
        .attach('avatar', `${config.asset.folder}/red-tfm.png`, 'redtfm.png');
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.id, id);
      let newFileH = await hashfile(
        `${config.asset.folder}/img/collector/${id}.jpg`
      );
      const redFileH = newFileH;
      res = await chai.request(testConf.server).put(`/collector/${id}`)
        .set('Authorization', authHeader)
        .set('Content-Type', 'image/jpeg')
        .attach('avatar', `${config.asset.folder}/blue-tfm.jpg`, 'bluetfm.jpg');
      assert.strictEqual(res.statusCode, 200);
      const blueFileH = await hashfile(
        `${config.asset.folder}/img/collector/${id}.jpg`
      );
      assert.strictEqual(
        blueFileH,
        '6d7c22be2a20238c4874bcb00f204cfcb417ffda72cf26298d8726ba27ef51db'
      );
      assert.notEqual(blueFileH, redFileH, 'Blue and red avatar - same hash');
      res = await chai.request(testConf.server).put(`/collector/${id}`)
        .set('Authorization', authHeader)
        .set('Content-Type', 'image/png')
        .attach('avatar', `${config.asset.folder}/red-tfm.png`, 'redtfm.png');
      assert.strictEqual(res.statusCode, 200);
      newFileH = await hashfile(
        `${config.asset.folder}/img/collector/${id}.jpg`
      );
      assert.strictEqual(newFileH, redFileH);
    });

  });
});
