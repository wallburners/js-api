import assert from 'assert';
import fetch from 'node-fetch';

import data from '../helpers/data.js';
import { halfLogin } from '../helpers/login.js';

import testConf from '../config.js';

describe('Edition', () => {
  it('gets info wihtout being logged', async () => {
    const response = await fetch(
      `${testConf.server}/edition/${data.banksyEdition}`,
    );
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body.name, 'Girl with Balloon');
    assert.strictEqual(body.editions[0].rarenesscode, 'unique');
    assert.match(body.description, /<strong>Banksy<\/strong>/);
  });

  it('gets info wihtout being half-logged', async () => {
    const { authHeader } = await halfLogin();
    const response = await fetch(
      `${testConf.server}/edition/${data.banksyEdition}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body.name, 'Girl with Balloon');
  });

  it('gets info for non-existing editon', async () => {
    const response = await fetch(
      `${testConf.server}/edition/9999999999999999999`,
    );
    assert.strictEqual(response.status, 404);
  });
});
