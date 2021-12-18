import assert from 'assert';
import crypto from 'crypto';
import fetch from 'node-fetch';

import web3 from '../../utils/web3.js';
import sql from '../../utils/db.js';

import login from '../helpers/login.js';
import createBurnForAccount from '../helpers/createBurnForAccount.js';
import ensureWalletCollector from '../helpers/setupAccount.js';
import testConfig from '../config.js';

let ownerLogin;
let owner;
let burnId;
let signedNonce;
let nonce;

describe('Burn host', () => {
  before(async () => {
    [owner] = await web3.eth.getAccounts();
    burnId = (await createBurnForAccount(owner)).tokenId;
    ownerLogin = await login(owner);
    const res = await fetch(
      `${testConfig.server}/burntransfer/${burnId}`,
      { method: 'put', headers: { Authorization: ownerLogin.authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.ok(body.hostnonce.startsWith('0x'));
    nonce = body.hostnonce;
    signedNonce = await web3.eth.sign(nonce, owner);
  });

  it('No such burn', async () => {
    const ecdh = crypto.createECDH('secp256k1');
    const pubKey = ecdh.generateKeys('hex');
    const badBurn = '0x1111111111111111111111111111111111111111111111111111111111111111';
    const res = await fetch(`${testConfig.server}/burnhost/${badBurn}`, {
      method: 'put',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        signednonce: `${nonce}-${signedNonce}`,
        publickey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 409);
  });

  it('Invalid nonce', async () => {
    const ecdh = crypto.createECDH('secp256k1');
    const pubKey = ecdh.generateKeys('hex');
    const res = await fetch(`${testConfig.server}/burnhost/${burnId}`, {
      method: 'put',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        signednonce: `${nonce}-invalid-${signedNonce}`,
        publickey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 409);
  });

  it('Tampered nonce', async () => {
    const ecdh = crypto.createECDH('secp256k1');
    const pubKey = ecdh.generateKeys('hex');
    const res = await fetch(`${testConfig.server}/burnhost/${burnId}`, {
      method: 'put',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        signednonce: `0xbad101ce-${signedNonce}`,
        publickey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 409);
  });

  it('Not owner - MUST BE LAST TEST', async () => {
    const ecdh = crypto.createECDH('secp256k1');
    const pubKey = ecdh.generateKeys('hex');
    const [, , anotherAccount] = await web3.eth.getAccounts();
    await ensureWalletCollector(anotherAccount);
    const xferInvocation = web3.WBR.methods.transferFrom(
      owner, anotherAccount, burnId,
    );
    const gasEstimate = await xferInvocation.estimateGas({ from: owner });
    await xferInvocation.send({ from: owner, gas: gasEstimate });
    let rows = { length: 0 };
    while (rows.length !== 1 || rows[0].owner_id === ownerLogin.id) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT owner_id FROM burn WHERE nft_id=${burnId}`,
      );
      // eslint-disable-next-line no-await-in-loop
      await new Promise((res) => setTimeout(res, 10));
    }
    const res = await fetch(`${testConfig.server}/burnhost/${burnId}`, {
      method: 'put',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        signednonce: `${nonce}-${signedNonce}`,
        publickey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 409);
  });
});
