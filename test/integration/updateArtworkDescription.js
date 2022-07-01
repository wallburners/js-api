import fetch from 'node-fetch';
import assert from 'assert';

import sql from '../../utils/db.js';

import testConf from '../config.js';

import data from '../helpers/data.js';

let workId;
const addr = (await sql.query(
  'SELECT * FROM contract WHERE id=1',
))[0][0].contract_addr.toString('hex');
const contractAddr = `0x${addr}`;

describe('Artwork admin updates', () => {
  it('creates work', async () => {
    const work = {
      rawdescription: { en: 'English', fr: 'Français' },
      name: 'work',
      lat: 43.608442,
      long: 3.880538,
      timestamp: 1656576780,
      droptimestamp: 7965381600,
      contractaddr: contractAddr,
    };
    const response = await fetch(`${testConf.server}/work/admin`, {
      method: 'post',
      body: JSON.stringify(work),
      headers: {
        Authorization: data.adminAuth,
        'Content-Type': 'application/json',
      },
    });
    assert.strictEqual(response.status, 200);
    const adminWork = await response.json();
    workId = adminWork.id;
    assert.strictEqual(adminWork.rawdescription.fr, 'Français');
    assert.strictEqual(adminWork.rawdescription.en, 'English');
    assert.strictEqual(adminWork.name, 'work');
    assert.strictEqual(adminWork.lat, 43.608442);
    assert.strictEqual(adminWork.long, 3.880538);
    assert.strictEqual(adminWork.timestamp, 1656576780);
    assert.strictEqual(adminWork.droptimestamp, 7965381600);
  });

  it('Update work', async () => {
    let response = await fetch(`${testConf.server}/work/admin/${workId}`, {
      headers: { Authorization: data.adminAuth },
    });
    assert.strictEqual(response.status, 200);
    const adminWork = await response.json();
    assert.strictEqual(adminWork.id, workId);
    assert.strictEqual(adminWork.name, 'work');
    adminWork.name = 'lavoro';
    adminWork.lat = -adminWork.lat;
    adminWork.long = -adminWork.long;
    adminWork.rawdescription.it = 'Italiano';
    delete adminWork.rawdescription.en;
    response = await fetch(`${testConf.server}/work/admin/${workId}`, {
      method: 'put',
      body: JSON.stringify(adminWork),
      headers: {
        Authorization: data.adminAuth,
        'Content-Type': 'application/json',
      },
    });
    assert.strictEqual(response.status, 200);
    const updatedWork = await response.json();
    assert.strictEqual(updatedWork.rawdescription.fr, 'Français');
    assert.strictEqual(updatedWork.rawdescription.en, undefined);
    assert.strictEqual(updatedWork.rawdescription.it, 'Italiano');
    assert.strictEqual(updatedWork.name, 'lavoro');
    assert.strictEqual(updatedWork.lat, -43.608442);
    assert.strictEqual(updatedWork.long, -3.880538);
    assert.strictEqual(updatedWork.timestamp, 1656576780);
    assert.strictEqual(updatedWork.droptimestamp, 7965381600);
  });

  it('Cannot update id or contract address (ignored)', async () => {
    let response = await fetch(`${testConf.server}/work/admin/${workId}`, {
      headers: { Authorization: data.adminAuth },
    });
    assert.strictEqual(response.status, 200);
    const adminWork = await response.json();
    assert.strictEqual(adminWork.id, workId);
    adminWork.id += 1;
    adminWork.name = 'travail';
    adminWork.contractaddress = '0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef';
    response = await fetch(`${testConf.server}/work/admin/${workId}`, {
      method: 'put',
      body: JSON.stringify(adminWork),
      headers: {
        Authorization: data.adminAuth,
        'Content-Type': 'application/json',
      },
    });
    assert.strictEqual(response.status, 200);
    const updatedWork = await response.json();
    assert.strictEqual(updatedWork.name, 'travail');
    assert.strictEqual(updatedWork.id, workId);
    assert.strictEqual(updatedWork.contractaddr, contractAddr);
  });

  it('Not found', async () => {
    const work = {
      rawdescription: { en: 'English', fr: 'Français' },
      name: 'work',
      lat: 43.608442,
      long: 3.880538,
      timestamp: 1656576780,
      droptimestamp: 7965381600,
    };
    const response = await fetch(`${testConf.server}/work/admin/404404`, {
      method: 'put',
      body: JSON.stringify(work),
      headers: {
        Authorization: data.adminAuth,
        'Content-Type': 'application/json',
      },
    });
    assert.strictEqual(response.status, 404);
  });

  it('Cannot read or update contract without rights', async () => {
    let response = await fetch(`${testConf.server}/work/admin/${workId}`, {
      headers: { Authorization: data.adminAuth },
    });
    assert.strictEqual(response.status, 200);
    const work = await response.json();
    work.name = 'will never be set';
    // This way we lose rights to read and update
    await sql.query('UPDATE artwork SET contract_id=2 WHERE id=?', [workId]);
    response = await fetch(`${testConf.server}/work/admin/${workId}`, {
      headers: { Authorization: data.adminAuth },
    });
    assert.strictEqual(response.status, 403);
    response = await fetch(`${testConf.server}/work/admin/${workId}`, {
      method: 'put',
      body: JSON.stringify(work),
      headers: {
        Authorization: data.adminAuth,
        'Content-Type': 'application/json',
      },
    });
    assert.strictEqual(response.status, 403);
  });
});
