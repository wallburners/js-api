import assert from 'assert';
import crypto from 'crypto';
import fetch from 'node-fetch';

import web3 from '../../utils/web3.js';
import sql from '../../utils/db.js';
import config from '../../config.js';

import { login } from '../helpers/login.js';
import createBurnForAccount from '../helpers/createBurnForAccount.js';
import ensureWalletCollector from '../helpers/setupAccount.js';

import editionSvc from '../../services/EditionService.js';

import testConfig from '../config.js';

const CURVE = 'prime256v1';

let ownerLogin;
let owner;
let burnId;
let edId;
let rank;
let contractMethods;
let signedNonce;
let nonce;
let appHdr;

describe('Burn host', () => {
  before(async () => {
    [owner] = await web3.eth.getAccounts();
    const { tokenId, editionId, newRank } = (await createBurnForAccount(owner));
    burnId = tokenId;
    edId = editionId;
    rank = newRank;
    const contractId = await editionSvc.getContractIdForEdition(editionId);
    contractMethods = web3.PNFT[contractId].methods;
    ownerLogin = await login(owner);
    const res = await fetch(
      `${testConfig.server}/burntransfer/${editionId}/${newRank}`,
      { method: 'put', headers: { Authorization: ownerLogin.authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    nonce = body.hostnonce;
    signedNonce = await web3.eth.sign(nonce, owner);
    const secret = Buffer.from(config.app.secret_b64, 'base64');
    const iv = crypto.randomBytes(16);
    const now = Math.round(Date.now() / 1000).toString();
    const cipher = crypto.createCipheriv('aes-256-cbc', secret, iv);
    const appToken = Buffer.concat(
      [iv, cipher.update(now), cipher.final()],
    ).toString('base64');
    appHdr = `Bearer wbr=${appToken}`;
  });

  it('No such burn - DEPRECATED death@3.0.0', async () => {
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const badBurn = '0x1111111111111111111111111111111111111111111111111111111111111111';
    const res = await fetch(`${testConfig.server}/burnhost/${badBurn}`, {
      method: 'put',
      headers: { 'Content-Type': 'application/json', Authorization: appHdr },
      body: JSON.stringify({
        signednonce: `${nonce}-${signedNonce}`,
        publickey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 409);
  });

  it('No such burn', async () => {
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const res = await fetch(`${testConfig.server}/burnhost/404404/1`, {
      method: 'put',
      headers: { 'Content-Type': 'application/json', Authorization: appHdr },
      body: JSON.stringify({
        signednonce: `${nonce}-${signedNonce}`,
        publickey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 409);
  });

  it('Invalid nonce - DEPRECATED death@3.0.0', async () => {
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const res = await fetch(`${testConfig.server}/burnhost/${burnId}`, {
      method: 'put',
      headers: { 'Content-Type': 'application/json', Authorization: appHdr },
      body: JSON.stringify({
        signednonce: `${nonce}-invalid-${signedNonce}`,
        publickey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 409);
  });

  it('Invalid nonce', async () => {
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const res = await fetch(`${testConfig.server}/burnhost/${edId}/${rank}`, {
      method: 'put',
      headers: { 'Content-Type': 'application/json', Authorization: appHdr },
      body: JSON.stringify({
        signednonce: `${nonce}-invalid-${signedNonce}`,
        publickey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 409);
  });

  it('Invalid app header - DEPRECATED death@3.0.0', async () => {
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const res = await fetch(`${testConfig.server}/burnhost/${burnId}`, {
      method: 'put',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer wbr=oCZ41B2MUbP/8Bjv8SAHUpRe9FH7BZuG/hikPpbiemI=',
      },
      body: JSON.stringify({
        signednonce: `${nonce}-invalid-${signedNonce}`,
        publickey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 403);
  });

  it('Invalid app header', async () => {
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const res = await fetch(`${testConfig.server}/burnhost/${edId}/${rank}`, {
      method: 'put',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer wbr=oCZ41B2MUbP/8Bjv8SAHUpRe9FH7BZuG/hikPpbiemI=',
      },
      body: JSON.stringify({
        signednonce: `${nonce}-invalid-${signedNonce}`,
        publickey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 403);
  });

  it('Tampered nonce - DEPRECATED death@3.0.0', async () => {
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const res = await fetch(`${testConfig.server}/burnhost/${burnId}`, {
      method: 'put',
      headers: { 'Content-Type': 'application/json', Authorization: appHdr },
      body: JSON.stringify({
        signednonce: `0xbad101ce-${signedNonce}`,
        publickey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 409);
  });

  it('Tampered nonce', async () => {
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const res = await fetch(`${testConfig.server}/burnhost/${edId}/${rank}`, {
      method: 'put',
      headers: { 'Content-Type': 'application/json', Authorization: appHdr },
      body: JSON.stringify({
        signednonce: `0xbad101ce-${signedNonce}`,
        publickey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 409);
  });
});

describe('Host when not owner - MUST BE LAST TEST', () => {
  const ecdh = crypto.createECDH(CURVE);
  const pubKey = ecdh.generateKeys('hex');

  before(async () => {
    const [, , anotherAccount] = await web3.eth.getAccounts();
    await ensureWalletCollector(anotherAccount);
    const xferInvocation = contractMethods.transferFrom(
      owner,
      anotherAccount,
      burnId,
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
      await new Promise((res) => { setTimeout(res, 10); });
    }
  });

  it('Not owner - DEPRECATED death@3.0.0', async () => {
    const res = await fetch(`${testConfig.server}/burnhost/${burnId}`, {
      method: 'put',
      headers: { 'Content-Type': 'application/json', Authorization: appHdr },
      body: JSON.stringify({
        signednonce: `${nonce}-${signedNonce}`,
        publickey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 409);
  });

  it('Not owner', async () => {
    const res = await fetch(`${testConfig.server}/burnhost/${edId}/${rank}`, {
      method: 'put',
      headers: { 'Content-Type': 'application/json', Authorization: appHdr },
      body: JSON.stringify({
        signednonce: `${nonce}-${signedNonce}`,
        publickey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 409);
  });
});
