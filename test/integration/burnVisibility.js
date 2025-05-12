import assert from 'assert';
import fetch from 'node-fetch';

import sql from '../../utils/db.js';

import contractSvc from '../../services/ContractService.js';

import { login } from '../helpers/login.js';
import ensureWalletCollector from '../helpers/setupAccount.js';
import createBurnForAccount from '../helpers/createBurnForAccount.js';

import testConf from '../config.js';

let owner;
let ownerAddr;
let tokenId;
let editionId;
let newRank;

function ownerInList(ownerId, collectors) {
  for (let i = 0; i < collectors.length; i++) {
    if (collectors[i].id === ownerId) {
      return true;
    }
  }
  return false;
}

describe('Invisible owner of burn', () => {
  before(async () => {
    const contractInfo = await contractSvc.getContractByDns('wallburners.art');
    const contract = await contractInfo.smartContract();
    [, , owner] = await contract.getSigners();
    ownerAddr = await owner.getAddress();
    await ensureWalletCollector(ownerAddr);
    const burnInfo = await createBurnForAccount(ownerAddr);
    tokenId = burnInfo.tokenId;
    editionId = burnInfo.editionId;
    newRank = parseInt(burnInfo.newRank, 10);
  });

  it('Setting invisibility', async () => {
    // DEPRECATED. death@3.0.0
    const { authHeader } = await login(owner);
    const res = await fetch(`${testConf.server}/burnshowowner/${tokenId}`, {
      method: 'put',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ showowner: false }),
    });
    assert.strictEqual(res.status, 200);
    const showOwner = await res.json();
    assert.strictEqual(showOwner, false);
  });

  it('Setting invisibility', async () => {
    const { authHeader } = await login(owner);
    const res = await fetch(
      `${testConf.server}/burnshowowner/${editionId}/${newRank}`,
      {
        method: 'put',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ showowner: false }),
      },
    );
    assert.strictEqual(res.status, 200);
    const showOwner = await res.json();
    assert.strictEqual(showOwner, false);
  });

  it('Not owner', async () => {
    // DEPRECATED. death@3.0.0
    const contractInfo = await contractSvc.getContractByDns('wallburners.art');
    const contract = await contractInfo.smartContract();
    const [, notOwner] = await contract.getSigners();
    const { authHeader } = await login(notOwner);
    const res = await fetch(`${testConf.server}/burnshowowner/${tokenId}`, {
      method: 'put',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ showowner: false }),
    });
    assert.strictEqual(res.status, 403);
  });

  it('Not owner', async () => {
    const contractInfo = await contractSvc.getContractByDns('wallburners.art');
    const contract = await contractInfo.smartContract();
    const [, notOwner] = await contract.getSigners();
    const { authHeader } = await login(notOwner);
    const res = await fetch(
      `${testConf.server}/burnshowowner/${editionId}/${newRank}`,
      {
        method: 'put',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ showowner: false }),
      },
    );
    assert.strictEqual(res.status, 403);
  });

  it('Burn not found', async () => {
    // DEPRECATED. death@3.0.0
    const { authHeader } = await login(owner);
    const noSuchBurn = '0x0000000000000000000000000000001111111111111111111111111111111111';
    const res = await fetch(`${testConf.server}/burnshowowner/${noSuchBurn}`, {
      method: 'put',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ showowner: false }),
    });
    assert.strictEqual(res.status, 404);
  });

  it('Burn not found', async () => {
    const { authHeader } = await login(owner);
    const res = await fetch(`${testConf.server}/burnshowowner/404404/1`, {
      method: 'put',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ showowner: false }),
    });
    assert.strictEqual(res.status, 404);
  });

  it('Check owner invisibility impacts', async () => {
    const { authHeader, id: ownerId } = await login(owner);
    // Ensure s.he does not want to be seen on any of his.er burns
    await sql.query(
      'UPDATE burn SET show_owner=0 WHERE owner_id=? AND edition_id=?',
      [ownerId, editionId],
    );
    // Info available when user logged.
    let res = await fetch(`${testConf.server}/burn/${editionId}/${newRank}`, {
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    let work = await res.json();
    assert.strictEqual(
      work.editions[0].burns[0].collector.name,
      `Mr Robot ${ownerAddr}`,
    );
    assert.strictEqual(work.collectors, undefined);
    res = await fetch(`${testConf.server}/collector/${ownerId}/works`, {
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    let workArray = await res.json();
    assert.strictEqual(workArray.works.length, 1);
    assert.strictEqual(workArray.works[0].showOwnerCount, undefined);
    assert.ok(
      ownerInList(ownerId, workArray.works[0].collectors),
      'Must find collector in list from collector works.',
    );
    res = await fetch(`${testConf.server}/collector/${ownerId}`, {
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    let collectorInfo = await res.json();
    assert.strictEqual(collectorInfo.workscount, 1);
    res = await fetch(`${testConf.server}/myburns`, {
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    workArray = await res.json();
    assert.strictEqual(workArray.works[0].showOwnerCount, undefined);
    const arr = workArray.works.filter(
      (w) => w.editions[0].id === editionId.toString()
        && w.editions[0].burns[0].rank === newRank,
    );
    assert.strictEqual(arr.length, 1);
    assert.strictEqual(arr[0].editions[0].burns[0].showowner, false);
    res = await fetch(`${testConf.server}/curator/2/works`, {
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    workArray = await res.json();
    assert.strictEqual(workArray.works.length, 1);
    assert.strictEqual(workArray.works[0].showOwnerCount, undefined);
    assert.ok(
      ownerInList(ownerId, workArray.works[0].collectors),
      'Must find collector in list from curator works.',
    );
    res = await fetch(`${testConf.server}/tags/ladyK/works`, {
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    workArray = await res.json();
    assert.strictEqual(workArray.works.length, 1);
    assert.strictEqual(workArray.works[0].showOwnerCount, undefined);
    assert.ok(
      ownerInList(ownerId, workArray.works[0].collectors),
      'Must find collector in list for tag ladyK.',
    );
    res = await fetch(`${testConf.server}/artist/2/works`, {
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    workArray = await res.json();
    assert.strictEqual(workArray.works.length, 1);
    assert.strictEqual(workArray.works[0].showOwnerCount, undefined);
    assert.ok(
      ownerInList(ownerId, workArray.works[0].collectors),
      'Must find collector in artworks created by Lady K.',
    );
    // Info not available to public.
    res = await fetch(`${testConf.server}/burn/${editionId}/${newRank}`);
    assert.strictEqual(res.status, 200);
    work = await res.json();
    assert.strictEqual(work.editions[0].burns[0].collector.name, 'Anonymous');
    res = await fetch(`${testConf.server}/edition/${editionId}`, {
      headers: { 'Accept-Language': 'fr' },
    });
    assert.strictEqual(res.status, 200);
    work = await res.json();
    work.editions[0].burns.forEach((burn) => {
      if (burn.rank === newRank) {
        assert.strictEqual(burn.collector.name, 'Anonyme');
      }
    });
    res = await fetch(`${testConf.server}/work/${work.id}`);
    assert.strictEqual(res.status, 200);
    work = await res.json();
    work.editions.forEach((edition) => {
      if (edition.id === editionId.toString()) {
        edition.burns.forEach((burn) => {
          if (burn.rank === newRank) {
            assert.strictEqual(burn.collector.name, 'Anonymous');
          }
        });
      }
    });
    res = await fetch(`${testConf.server}/collector/${ownerId}/works`);
    assert.strictEqual(res.status, 200);
    workArray = await res.json();
    assert.strictEqual(workArray.works.length, 0);
    res = await fetch(`${testConf.server}/collector/${ownerId}`);
    assert.strictEqual(res.status, 200);
    collectorInfo = await res.json();
    assert.strictEqual(collectorInfo.workscount, 0);
    res = await fetch(`${testConf.server}/curator/2/works`);
    assert.strictEqual(res.status, 200);
    workArray = await res.json();
    assert.strictEqual(workArray.works.length, 1);
    assert.strictEqual(workArray.works[0].showOwnerCount, undefined);
    assert.ok(
      !ownerInList(ownerId, workArray.works[0].collectors),
      'Should not find collector in list from curator works.',
    );
    res = await fetch(`${testConf.server}/tags/ladyK/works`);
    assert.strictEqual(res.status, 200);
    workArray = await res.json();
    assert.strictEqual(workArray.works.length, 1);
    assert.strictEqual(workArray.works[0].showOwnerCount, undefined);
    assert.ok(
      !ownerInList(ownerId, workArray.works[0].collectors),
      'Should not find collector in list for tag ladyK.',
    );
    res = await fetch(`${testConf.server}/artist/2/works`);
    assert.strictEqual(res.status, 200);
    workArray = await res.json();
    assert.strictEqual(workArray.works.length, 1);
    assert.strictEqual(workArray.works[0].showOwnerCount, undefined);
    assert.ok(
      !ownerInList(ownerId, workArray.works[0].collectors),
      'Should not find collector in artworks created by Lady K.',
    );
  });
});
