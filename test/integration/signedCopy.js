import assert from 'assert';
import fetch from 'node-fetch';

import signedCopySvc from '../../services/SignedCopyService.js';
import contractSvc from '../../services/ContractService.js';

import { login } from '../helpers/login.js';
import createBurnForAccount from '../helpers/createBurnForAccount.js';
import testConfig from '../config.js';

const contractInfo = await contractSvc.getContractByDns('wallburners.art');
const contract = await contractInfo.smartContract();
const [wbAccount, , , , owner, notOwner] = await contract.getSigners();
const ownerLogin = await login(owner);
const ownerAddr = await owner.getAddress();
const notOwnerAddr = await notOwner.getAddress();

let txHash;

describe('Ordering a signed copy', () => {
  it('Create burn and order copy - DEPRECATED death@3.0.0', async () => {
    const burnId = (await createBurnForAccount(ownerAddr)).tokenId;
    const tx = await contract.sendTransaction({
      from: owner,
      to: wbAccount,
      value: '1000000000',
    });
    txHash = tx.hash;
    const params = {
      burnid: burnId,
      address: {
        fullname: `Mr ${ownerAddr}`,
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
    assert.strictEqual(body.formats.length, 3);
    assert.strictEqual(body.formats[0].width, 120);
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
    assert.strictEqual(body.address.fullname, `Mr ${ownerAddr}`);
    res = await fetch(
      `${testConfig.server}/myburns`,
      { headers: { Authorization: ownerLogin.authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const { works } = await res.json();
    const [work] = works.filter((w) => w.editions[0].burns[0].id === burnId);
    assert.strictEqual(work.editions[0].burns[0].signedcopytxhash, txHash);
  }).timeout(4000);

  it('Create burn and order copy', async () => {
    const { tokenId: burnId, editionId, newRank } = await createBurnForAccount(
      ownerAddr,
    );
    const tx = await contract.sendTransaction({
      from: owner,
      to: wbAccount,
      value: '1000000000',
    });
    txHash = tx.hash;
    const params = {
      editionid: editionId,
      rank: newRank,
      address: {
        fullname: `Mr ${ownerAddr}`,
        street1: '53 rue du test',
        postalcode: '75001',
        city: 'PARIS',
        country: 'FR',
      },
      height: 1024,
      width: 768,
    };
    let res = await fetch(
      `${testConfig.server}/signedcopy/${editionId}/${newRank}`,
      { headers: { Authorization: ownerLogin.authHeader } },
    );
    assert.strictEqual(res.status, 200);
    let body = await res.json();
    assert.match(body.addresstopay, /^0x/);
    assert.strictEqual(body.formats.length, 3);
    assert.strictEqual(body.formats[0].width, 120);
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
    assert.strictEqual(body.address.fullname, `Mr ${ownerAddr}`);
    res = await fetch(
      `${testConfig.server}/myburns`,
      { headers: { Authorization: ownerLogin.authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const { works } = await res.json();
    const [work] = works.filter((w) => w.editions[0].burns[0].id === burnId);
    assert.strictEqual(work.editions[0].burns[0].signedcopytxhash, txHash);
  }).timeout(4000);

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
    const burnId = (await createBurnForAccount(ownerAddr)).tokenId;
    const tx = await contract.sendTransaction({
      from: notOwner,
      to: wbAccount,
      value: '1000000000',
    });
    const notOwnerTxHash = tx.hash;
    const params = {
      burnid: burnId,
      address: {
        fullname: `Mr ${notOwnerAddr}`,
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
  }).timeout(4000);

  it('Order copy for a burn you don\'t own', async () => {
    const notOwnerLogin = await login(notOwner);
    const { editionId, newRank } = await createBurnForAccount(ownerAddr);
    const tx = await contract.sendTransaction({
      from: notOwner,
      to: wbAccount,
      value: '1000000000',
    });
    const notOwnerTxHash = tx.hash;
    const params = {
      editionid: editionId,
      rank: newRank,
      address: {
        fullname: `Mr ${notOwnerAddr}`,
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
  }).timeout(4000);

  it('Order copy for bad burns - DEPRECATED death@3.0.0', async () => {
    const tx = await contract.sendTransaction({
      from: owner,
      to: wbAccount,
      value: '1000000000',
    });
    const anotherTxHash = tx.hash;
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
  }).timeout(4000);

  it('Order copy for bad burns', async () => {
    const tx = await contract.sendTransaction({
      from: owner,
      to: wbAccount,
      value: '1000000000',
    });
    const anotherTxHash = tx.hash;
    const params = {
      editionid: '404404',
      rank: 1,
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
    params.editionid = 'notaneditionid';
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
  }).timeout(4000);
});
