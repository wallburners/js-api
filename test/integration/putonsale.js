import assert from 'assert';
import fetch from 'node-fetch';

import sql from '../../utils/db.js';

import Burn from '../../models/Burn.js';
import contractService from '../../services/ContractService.js';

import { login } from '../helpers/login.js';
import data from '../helpers/data.js';

import testConfig from '../config.js';

let ownerAccount;
let ownerId;
let authHeader;
let rank;

describe('Puts on sale', () => {
  before(async () => {
    const cInfo = await contractService.getContractByDns('wallburners.art');
    const contract = await cInfo.smartContract();
    [, ownerAccount] = await contract.getAccounts();
    const log = await login(ownerAccount);
    authHeader = log.authHeader;
    ownerId = log.id;
    const [rows] = await sql.query(
      'SELECT IFNULL(MAX(rank), 0) + 1 rank FROM burn WHERE edition_id=2',
    );
    assert.strictEqual(rows.length, 1);
    rank = rows[0].rank;
    const [res] = await sql.query(
      `INSERT INTO burn (edition_id, rank, owner_id, contract_id, nft_id)
       VALUES (2, ?, ?, ?, ${Burn.toBurnId(2, rank)})`,
      [rank, ownerId, data.wbCId],
    );
    assert.strictEqual(res.affectedRows, 1);
  });

  it('Normal case', async () => {
    const res = await fetch(`${testConfig.server}/burn/2/${rank}/putonsale`, {
      method: 'put',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ price: '4000000000000' }),
    });
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.price, '4000000000000');
    const [rows] = await sql.query(
      'SELECT wei_price FROM burn WHERE edition_id=2 AND rank=?',
      [rank],
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].wei_price, '4000000000000');
  });

  it('Non-existing rank', async () => {
    const res = await fetch(
      `${testConfig.server}/burn/2/${rank + 1}/putonsale`,
      {
        method: 'put',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ price: '4000000000000' }),
      },
    );
    assert.strictEqual(res.status, 404);
  });

  it('Not logged', async () => {
    const res = await fetch(
      `${testConfig.server}/burn/2/${rank}/putonsale`,
      {
        method: 'put',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ price: '4000000000000' }),
      },
    );
    assert.strictEqual(res.status, 401);
  });

  it('Not owner', async () => {
    let [res] = await sql.query(
      'UPDATE burn SET owner_id=1 WHERE edition_id=2 AND rank=?',
      [rank],
    );
    assert.strictEqual(res.affectedRows, 1);
    res = await fetch(
      `${testConfig.server}/burn/2/${rank}/putonsale`,
      {
        method: 'put',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ price: '4000000000000' }),
      },
    );
    assert.strictEqual(res.status, 403);
  });

  after(async () => {
    const [res] = await sql.query(
      'DELETE FROM burn WHERE edition_id=2 AND rank=?',
      [rank],
    );
    assert.strictEqual(res.affectedRows, 1);
  });
});
