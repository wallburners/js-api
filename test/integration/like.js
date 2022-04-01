import assert from 'assert';
import fetch from 'node-fetch';

import sql from '../../utils/db.js';
import web3 from '../../utils/web3.js';

import { login } from '../helpers/login.js';
import data from '../helpers/data.js';

import testConf from '../config.js';

describe('Like/Unlike artwork', () => {
  it('Add one like to Banksy burn and get it back', async () => {
    const [account] = await web3.eth.getAccounts();
    const { authHeader } = await login(account);
    let res = await fetch(`${testConf.server}/work/${data.banksyWork}/like`, {
      method: 'put',
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    let body = await res.json();
    assert.strictEqual(body.likecount, 2);
    assert.strictEqual(body.userliked, true);
    res = await fetch(`${testConf.server}/work/${data.banksyWork}/like`, {
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.likecount, 2);
    assert.strictEqual(body.userliked, true);
    res = await fetch(`${testConf.server}/work/${data.banksyWork}/like`);
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.likecount, 2);
    assert.strictEqual(body.userliked, false);
    res = await fetch(`${testConf.server}/tags/red/works`, {
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.works[0].likecount, 2);
    assert.strictEqual(body.works[0].userliked, true);
    res = await fetch(`${testConf.server}/tags/red/works`);
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.works[0].likecount, 2);
    assert.strictEqual(body.works[0].userliked, undefined);
    res = await fetch(
      `${testConf.server}/burn/${data.banksyEdition}/${data.banksyRank}`,
    );
    let work = await res.json();
    assert.strictEqual(work.likeCount, undefined);
    assert.strictEqual(work.likecount, 2);
    assert.strictEqual(work.userliked, undefined);
    res = await fetch(
      `${testConf.server}/burn/${data.banksyEdition}/${data.banksyRank}`,
      { headers: { Authorization: authHeader } },
    );
    work = await res.json();
    assert.strictEqual(work.userliked, true);
    res = await fetch(`${testConf.server}/work/${data.banksyWork}/like`, {
      method: 'delete',
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.likecount, 1);
    assert.strictEqual(body.userliked, false);
    res = await fetch(
      `${testConf.server}/burn/${data.banksyEdition}/${data.banksyRank}`,
      { headers: { Authorization: authHeader } },
    );
    work = await res.json();
    assert.strictEqual(work.likecount, 1);
    assert.strictEqual(work.userliked, false);
    res = await fetch(`${testConf.server}/tags/red/works`, {
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.works[0].likecount, 1);
    assert.strictEqual(body.works[0].userliked, false);
  });

  it('Double like', async () => {
    const [account] = await web3.eth.getAccounts();
    const { authHeader } = await login(account);
    let res = await fetch(`${testConf.server}/work/${data.banksyWork}/like`, {
      method: 'put',
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    let body = await res.json();
    assert.strictEqual(body.likecount, 2);
    assert.strictEqual(body.userliked, true);
    res = await fetch(`${testConf.server}/work/${data.banksyWork}/like`, {
      method: 'put',
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.likecount, 2);
    assert.strictEqual(body.userliked, true);
  });

  it('Double unlike', async () => {
    const [account] = await web3.eth.getAccounts();
    const { authHeader } = await login(account);
    let res = await fetch(`${testConf.server}/work/${data.banksyWork}/like`, {
      method: 'delete',
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    let body = await res.json();
    assert.strictEqual(body.likecount, 1);
    assert.strictEqual(body.userliked, false);
    res = await fetch(`${testConf.server}/work/${data.banksyWork}/like`, {
      method: 'delete',
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.likecount, 1);
    assert.strictEqual(body.userliked, false);
  });

  it('Like non-existing work', async () => {
    const [account] = await web3.eth.getAccounts();
    const { authHeader } = await login(account);
    const res = await fetch(`${testConf.server}/work/99999999/like`, {
      method: 'put',
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 404);
  });

  after(async () => {
    sql.query(`DELETE FROM artwork_like WHERE artwork_id=${data.banksyWork}
               AND liker_id != 1`);
  });
});
