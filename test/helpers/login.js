import fetch from 'node-fetch';

import web3 from '../../utils/web3.js';

import testConf from '../config.js';

import ensureWalletCollector from './setupAccount.js';

async function login(account) {
  const res = await fetch(`${testConf.server}/login`);
  const authenticateHdr = res.headers.get('www-authenticate');
  const bearerStart = 'Bearer realm="wbr", challenge="';
  const collectorId = await ensureWalletCollector(account);
  const challenge = authenticateHdr.slice(bearerStart.length, -1);
  const signed = await web3.eth.sign(challenge, account);
  return { id: collectorId, authHeader: `Bearer wbr.${challenge}.${signed}` };
}

export default login;
