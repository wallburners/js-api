import fetch from 'node-fetch';

import web3 from '../../utils/web3.js';

import testConf from '../config.js';

import ensureWalletCollector from './setupAccount.js';

async function login(account, dns = 'wallburners.art') {
  const addr = account.privateKey ? account.address : account;
  const res = await fetch(`${testConf.server}/login`, {
    headers: { Host: dns },
  });
  const authenticateHdr = res.headers.get('www-authenticate');
  const bearerStart = 'Bearer realm="wbr", challenge="';
  const collectorId = await ensureWalletCollector(addr, dns);
  const challenge = authenticateHdr.slice(bearerStart.length, -1);
  const signed = account.privateKey
    ? (await web3.eth.accounts.sign(challenge, account.privateKey)).signature
    : await web3.eth.sign(challenge, addr);
  return { id: collectorId, authHeader: `Bearer wbr.${challenge}.${signed}` };
}

async function halfLogin() {
  // Login only at metamask level (no collector)
  const account = await web3.eth.accounts.create();
  const res = await fetch(`${testConf.server}/login`);
  const authenticateHdr = res.headers.get('www-authenticate');
  const bearerStart = 'Bearer realm="wbr", challenge="';
  const challenge = authenticateHdr.slice(bearerStart.length, -1);
  const signed = await web3.eth.accounts.sign(challenge, account.privateKey);
  return { authHeader: `Bearer wbr.${challenge}.${signed.signature}` };
}

export { login, halfLogin };
