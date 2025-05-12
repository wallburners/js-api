import fetch from 'node-fetch';

import contractSvc from '../../services/ContractService.js';

import testConf from '../config.js';

import ensureWalletCollector from './setupAccount.js';

/**
 * @param account A signer
 */
async function login(account, dns = 'wallburners.art') {
  const contractInfo = await contractSvc.getContractByDns(dns);
  const contract = await contractInfo.smartContract();
  const accnt = account ?? (await contract.getSigners())[0];
  const addr = await accnt.getAddress();
  const res = await fetch(`${testConf.server}/login`, {
    headers: { Host: dns },
  });
  const authenticateHdr = res.headers.get('www-authenticate');
  const bearerStart = 'Bearer realm="wbr", challenge="';
  const collectorId = await ensureWalletCollector(addr, dns);
  const challenge = authenticateHdr.slice(bearerStart.length, -1);
  const signed = accnt.privateKey
    ? (await contract.sign(challenge, accnt.privateKey)).signature
    : await contract.signWithEOA(challenge, accnt);
  return {
    id: collectorId,
    authHeader: `Bearer wbr.${challenge}.${signed}`,
    account: accnt,
    accountAddr: addr,
  };
}

async function halfLogin() {
  // Login only at metamask level (no collector)
  const contractInfo = await contractSvc.getContractByDns('wallburners.art');
  const contract = await contractInfo.smartContract();
  const account = await contract.createSigner();
  const res = await fetch(`${testConf.server}/login`);
  const authenticateHdr = res.headers.get('www-authenticate');
  const bearerStart = 'Bearer realm="wbr", challenge="';
  const challenge = authenticateHdr.slice(bearerStart.length, -1);
  const signed = await contract.sign(challenge, account.privateKey);
  return {
    authHeader: `Bearer wbr.${challenge}.${signed.signature}`,
    ethAddr: account.address,
  };
}

async function newLoggedInPwdAccount(dns = 'wallburners.art') {
  const now = Date.now();
  const email = `auto${now}@${dns}`;
  const password = 'password';
  let res = await fetch(`${testConf.server}/collector`, {
    method: 'POST',
    body: JSON.stringify({
      email,
      password,
      rawdescription: 'Auto description for tests',
    }),
    headers: {
      Host: dns,
      'Content-Type': 'application/json',
    },
  });
  res = await fetch(`${testConf.server}/login`, {
    method: 'POST',
    body: JSON.stringify({ email, password }),
    headers: {
      Host: dns,
      'Content-Type': 'application/json',
    },
  });
  const { collectorId, header } = await res.json();
  return {
    id: collectorId,
    authHeader: header,
    email,
    password,
  };
}

export { login, halfLogin, newLoggedInPwdAccount };
