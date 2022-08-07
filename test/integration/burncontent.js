import assert from 'assert';
import crypto from 'crypto';
import fetch from 'node-fetch';

import data from '../helpers/data.js';
import testConfig from '../config.js';

const CURVE = 'prime256v1';

describe('Call burn content DEPRECATED - death@3.0.0', () => {
  it('Burn not found', async () => {
    const burnId = '0x1111111111111111111111111111111111111111111111111111111111111111';
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const res = await fetch(
      `${testConfig.server}/burncontent/${burnId}/0x${pubKey}`,
    );
    assert.strictEqual(res.status, 404);
  });

  it('Burn not found', async () => {
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const res = await fetch(
      `${testConfig.server}/burncontent/${data.banksyBurn}/0x${pubKey}`,
    );
    assert.strictEqual(res.status, 404);
  });
});

describe('Call burn content', () => {
  it('Burn not found', async () => {
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const res = await fetch(
      `${testConfig.server}/burncontent/404404/1/0x${pubKey}`,
    );
    assert.strictEqual(res.status, 404);
  });

  it('Burn not found', async () => {
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const res = await fetch(
      `${testConfig.server}/burncontent/404404/1/0x${pubKey}`,
    );
    assert.strictEqual(res.status, 404);
  });
});
