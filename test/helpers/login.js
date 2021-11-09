'use strict';

const chai = require('chai');
const chaiHttp = require('chai-http');
const web3 = require('../../utils/web3');
const config = require('../../config');

const testConf = require('../config');

const {ensureWalletCollector} = require('../helpers/setupAccount');

chai.use(chaiHttp);

module.exports = async function login() {
  let res = await chai.request(testConf.server).get('/login');
  const authenticateHdr = res.headers['www-authenticate'];
  const bearerStart = 'Bearer realm="wbr", challenge="';
  const account = (await web3.eth.getAccounts())[0];
  const collectorId = await ensureWalletCollector(account);
  const challenge = authenticateHdr.slice(bearerStart.length, -1);
  const signed = await web3.eth.sign(challenge, account);
  return {id: collectorId, authHeader : `Bearer wbr.${challenge}.${signed}`};
}
