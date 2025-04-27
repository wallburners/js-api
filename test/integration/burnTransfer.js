import assert from 'assert';
import fetch from 'node-fetch';

import contractSvc from '../../services/ContractService.js';

import data from '../helpers/data.js';
import { login } from '../helpers/login.js';
import testConfig from '../config.js';

async function getAccounts() {
  const contractInfo = await contractSvc.getContractByDns('wallburners.art');
  const contract = await contractInfo.smartContract();
  return contract.getAccounts();
}

describe('Burn Transfer', () => {
  it('get status', async () => {
    // DEPRECATED. death@3.0.0
    const res = await fetch(
      `${testConfig.server}/burntransfer/${data.banksyBurn}`,
    );
    assert.strictEqual(res.status, 200);
    const encStatus = (await res.json()).status;
    assert.strictEqual(encStatus, 'accessible');
  });

  it('get status', async () => {
    // DEPRECATED. death@3.0.0
    const res = await fetch(
      `${testConfig.server}/burntransfer/${data.banksyEdition}/${data.banksyRank}`,
    );
    assert.strictEqual(res.status, 200);
    const encStatus = (await res.json()).status;
    assert.strictEqual(encStatus, 'accessible');
  });

  it('burn not found', async () => {
    // DEPRECATED. death@3.0.0
    const res = await fetch(
      `${testConfig.server}/burntransfer/0x1111111111111111111111111111111111111111111111111111111111111111`,
    );
    assert.strictEqual(res.status, 404);
  });

  it('burn not found', async () => {
    const res = await fetch(
      `${testConfig.server}/burntransfer/404404/1`,
    );
    assert.strictEqual(res.status, 404);
  });

  it('cannot init transfer for burn you don\'t own', async () => {
    // DEPRECATED. death@3.0.0
    const account = (await getAccounts())[1];
    const { authHeader } = await login(account);
    const res = await fetch(
      `${testConfig.server}/burntransfer/${data.banksyBurn}`,
      { method: 'put', headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 403);
  });

  it('cannot init transfer for burn you don\'t own', async () => {
    const account = (await getAccounts())[1];
    const { authHeader } = await login(account);
    const res = await fetch(
      `${testConfig.server}/burntransfer/${data.banksyEdition}/${data.banksyRank}`,
      { method: 'put', headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 403);
  });

  it('cannot init transfer for burn not found', async () => {
    // DEPRECATED. death@3.0.0
    const account = (await getAccounts())[0];
    const { authHeader } = await login(account);
    const res = await fetch(
      `${testConfig.server}/burntransfer/0x1111111111111111111111111111111111111111111111111111111111111111`,
      { method: 'put', headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 404);
  });

  it('cannot init transfer for burn not found', async () => {
    const account = (await getAccounts())[0];
    const { authHeader } = await login(account);
    const res = await fetch(
      `${testConfig.server}/burntransfer/404404/1`,
      { method: 'put', headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 404);
  });
});
