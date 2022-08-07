import assert from 'assert';
import fetch from 'node-fetch';

import web3 from '../../utils/web3.js';

import signedCopySvc from '../../services/SignedCopyService.js';
import contractSvc from '../../services/ContractService.js';

import { login } from '../helpers/login.js';
import createBurnForAccount from '../helpers/createBurnForAccount.js';
import testConfig from '../config.js';

const [wbAccount, , , , owner, notOwner] = await web3.eth.getAccounts();
const ownerLogin = await login(owner);
const contractAddr = (await contractSvc.getWBRContract()).addr;

let txHash;

describe('Ordering a signed copy', () => {
  it('Create burn and order copy - DEPRECATED death@3.0.0', async () => {
    const burnId = (await createBurnForAccount(owner)).tokenId;
    const tx = await web3.eth.sendTransaction({
      from: owner,
      to: wbAccount,
      value: '1000000000',
    });
    txHash = tx.transactionHash;
    const params = {
      burnid: burnId,
      address: {
        fullname: `Mr ${owner}`,
        street1: '53 rue du test',
        postalcode: '75001',
        city: 'PARIS',
        country: 'FR',
      },
      height: 1024,
      width: 768,
    };
    let res = await fetch(
      `${testConfig.server}/signedcopy/${burnId}`,
      { headers: { Authorization: ownerLogin.authHeader } },
    );
    assert.strictEqual(res.status, 200);
    let body = await res.json();
    assert.strictEqual(body.length, 3);
    assert.strictEqual(body[0].width, 120);
    res = await fetch(
      `${testConfig.server}/signedcopy/order/${txHash}`,
      {
        method: 'put',
        headers: {
          Authorization: ownerLogin.authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params),
      },
    );
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.status, 'accepted');
    assert.strictEqual(body.burnid, burnId);
    assert.strictEqual(body.address.fullname, `Mr ${owner}`);
    res = await fetch(
      `${testConfig.server}/myburns`,
      { headers: { Authorization: ownerLogin.authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const { works } = await res.json();
    const [work] = works.filter((w) => w.editions[0].burns[0].id === burnId);
    assert.strictEqual(work.editions[0].burns[0].signedcopytxhash, txHash);
  });

  it('Create burn and order copy', async () => {
    const { tokenId: burnId } = await createBurnForAccount(owner);
    const tx = await web3.eth.sendTransaction({
      from: owner,
      to: wbAccount,
      value: '1000000000',
    });
    txHash = tx.transactionHash;
    const params = {
      burnid: burnId,
      contractaddr: contractAddr,
      address: {
        fullname: `Mr ${owner}`,
        street1: '53 rue du test',
        postalcode: '75001',
        city: 'PARIS',
        country: 'FR',
      },
      height: 1024,
      width: 768,
    };
    let res = await fetch(
      `${testConfig.server}/signedcopy/${contractAddr}/${burnId}`,
      { headers: { Authorization: ownerLogin.authHeader } },
    );
    assert.strictEqual(res.status, 200);
    let body = await res.json();
    assert.strictEqual(body.length, 3);
    assert.strictEqual(body[0].width, 120);
    res = await fetch(
      `${testConfig.server}/signedcopy/order/${txHash}`,
      {
        method: 'put',
        headers: {
          Authorization: ownerLogin.authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params),
      },
    );
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.status, 'accepted');
    assert.strictEqual(body.burnid, burnId);
    assert.strictEqual(body.address.fullname, `Mr ${owner}`);
    res = await fetch(
      `${testConfig.server}/myburns`,
      { headers: { Authorization: ownerLogin.authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const { works } = await res.json();
    const [work] = works.filter((w) => w.editions[0].burns[0].id === burnId);
    assert.strictEqual(work.editions[0].burns[0].signedcopytxhash, txHash);
  });

  it('Get info about signed copy order', async () => {
    const res = await fetch(
      `${testConfig.server}/signedcopy/order/${txHash}`,
      { headers: { Authorization: ownerLogin.authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.status, 'accepted');
    assert.strictEqual(body.txhash, txHash);
  });

  it('Change order address after shipping', async () => {
    await signedCopySvc.startProduction(txHash);
    await signedCopySvc.ship(txHash);
    const res = await fetch(
      `${testConfig.server}/signedcopy/order/${txHash}`,
      {
        method: 'put',
        headers: {
          Authorization: ownerLogin.authHeader,
          'Content-Type': 'application/json',
        },
        body: '{ "address" : { "fullname" : "toto" } }',
      },
    );
    assert.strictEqual(res.status, 409);
  });

  it('Order copy for a burn you don\'t own - DEPRECATED death@3', async () => {
    const notOwnerLogin = await login(notOwner);
    const burnId = (await createBurnForAccount(owner)).tokenId;
    const tx = await web3.eth.sendTransaction({
      from: notOwner,
      to: wbAccount,
      value: '1000000000',
    });
    const notOwnerTxHash = tx.transactionHash;
    const params = {
      burnid: burnId,
      address: {
        fullname: `Mr ${notOwner}`,
        street1: '53 rue du test',
        postalcode: '75001',
        city: 'PARIS',
        country: 'FR',
      },
      height: 1024,
      width: 768,
    };
    const res = await fetch(
      `${testConfig.server}/signedcopy/order/${notOwnerTxHash}`,
      {
        method: 'put',
        headers: {
          Authorization: notOwnerLogin.authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params),
      },
    );
    assert.strictEqual(res.status, 403);
  });

  it('Order copy for a burn you don\'t own', async () => {
    const notOwnerLogin = await login(notOwner);
    const burnId = (await createBurnForAccount(owner)).tokenId;
    const tx = await web3.eth.sendTransaction({
      from: notOwner,
      to: wbAccount,
      value: '1000000000',
    });
    const notOwnerTxHash = tx.transactionHash;
    const params = {
      burnid: burnId,
      contractaddr: contractAddr,
      address: {
        fullname: `Mr ${notOwner}`,
        street1: '53 rue du test',
        postalcode: '75001',
        city: 'PARIS',
        country: 'FR',
      },
      height: 1024,
      width: 768,
    };
    const res = await fetch(
      `${testConfig.server}/signedcopy/order/${notOwnerTxHash}`,
      {
        method: 'put',
        headers: {
          Authorization: notOwnerLogin.authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params),
      },
    );
    assert.strictEqual(res.status, 403);
  });

  it('Order copy for bad burns - DEPRECATED death@3.0.0', async () => {
    const tx = await web3.eth.sendTransaction({
      from: owner,
      to: wbAccount,
      value: '1000000000',
    });
    const anotherTxHash = tx.transactionHash;
    const params = {
      burnid: '0x1111111111111111111111111111111111111111111111111111111111111111',
      address: {
        fullname: `Mr ${notOwner}`,
        street1: '53 rue du test',
        postalcode: '75001',
        city: 'PARIS',
        country: 'FR',
      },
      height: 1024,
      width: 768,
    };
    let res = await fetch(
      `${testConfig.server}/signedcopy/order/${anotherTxHash}`,
      {
        method: 'put',
        headers: {
          Authorization: ownerLogin.authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params),
      },
    );
    assert.strictEqual(res.status, 404);
    params.burnid = '0x11111111111111111111111111111111111111g1111111111111111111111111';
    res = await fetch(
      `${testConfig.server}/signedcopy/order/${anotherTxHash}`,
      {
        method: 'put',
        headers: {
          Authorization: ownerLogin.authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params),
      },
    );
    assert.strictEqual(res.status, 400);
  });

  it('Order copy for bad burns', async () => {
    const tx = await web3.eth.sendTransaction({
      from: owner,
      to: wbAccount,
      value: '1000000000',
    });
    const anotherTxHash = tx.transactionHash;
    const params = {
      burnid: '0x1111111111111111111111111111111111111111111111111111111111111111',
      contractaddr: contractAddr,
      address: {
        fullname: `Mr ${notOwner}`,
        street1: '53 rue du test',
        postalcode: '75001',
        city: 'PARIS',
        country: 'FR',
      },
      height: 1024,
      width: 768,
    };
    let res = await fetch(
      `${testConfig.server}/signedcopy/order/${anotherTxHash}`,
      {
        method: 'put',
        headers: {
          Authorization: ownerLogin.authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params),
      },
    );
    assert.strictEqual(res.status, 404);
    params.burnid = '0x11111111111111111111111111111111111111g1111111111111111111111111';
    res = await fetch(
      `${testConfig.server}/signedcopy/order/${anotherTxHash}`,
      {
        method: 'put',
        headers: {
          Authorization: ownerLogin.authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params),
      },
    );
    assert.strictEqual(res.status, 400);
  });
});
