import assert from 'assert';
import fetch from 'node-fetch';

import sql from '../../utils/db.js';

import data from '../helpers/data.js';

import testConf from '../config.js';

let wbContractAddr;

describe('Burn', () => {
  before(async () => {
    const [[{ contract_addr: addr }]] = await sql.query(
      'SELECT contract_addr FROM contract WHERE dns="wallburners.art"',
    );
    wbContractAddr = `0x${addr.toString('hex')}`;
  });

  it('gets info for Banksy burn wihtout being logged', async () => {
    const response = await fetch(
      `${testConf.server}/burn/${data.banksyEdition}/${data.banksyRank}`,
    );
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body.name, 'Girl with Balloon');
    assert.strictEqual(body.editions[0].rareness, undefined);
    assert.strictEqual(body.editions[0].rarenesscode, 'unique');
    assert.match(body.description, /<strong>Banksy<\/strong>/);
  });

  it('gets info for Banksy by burnId', async () => {
    // DEPRECATED. death@3.0.0
    const response = await fetch(
      `${testConf.server}/burn/${data.banksyBurn}`,
    );
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body.name, 'Girl with Balloon');
    assert.match(body.description, /<strong>Banksy<\/strong>/);
  });

  it('gets info for Banksy by contract/nftId', async () => {
    const response = await fetch(
      `${testConf.server}/nft/${wbContractAddr}/${data.banksyBurn}`,
    );
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body.name, 'Girl with Balloon');
    assert.match(body.description, /<strong>Banksy<\/strong>/);
  });

  it('gets non-existing burnId', async () => {
    // DEPRECATED. death@3.0.0
    const response = await fetch(
      `${testConf.server}/burn/0x1111111111111111111111111111111122222222222222222222222222222222`,
    );
    assert.strictEqual(response.status, 404);
  });

  it('gets non-existing NFT', async () => {
    // DEPRECATED. death@3.0.0
    const response = await fetch(
      `${testConf.server}/nft/${wbContractAddr}/0x1111111111111111111111111111111122222222222222222222222222222222`,
    );
    assert.strictEqual(response.status, 404);
  });

  it('gets invalid burnId', async () => {
    // DEPRECATED. death@3.0.0
    const response = await fetch(
      `${testConf.server}/burn/OxFirstBurnEver`,
    );
    assert.strictEqual(response.status, 400);
  });

  it('gets invalid burnId', async () => {
    const response = await fetch(
      `${testConf.server}/nft/${wbContractAddr}/OxFirstBurnEver`,
    );
    assert.strictEqual(response.status, 400);
  });
});
