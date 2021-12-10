import assert from 'assert';
import crypto from 'crypto';
import fetch from 'node-fetch';

import data from '../helpers/data.js';
import testConfig from '../config.js';

describe('Call burn content', () => {
  it('Burn not found', async () => {
    const burnId = '0x1111111111111111111111111111111111111111111111111111111111111111';
    const ecdh = crypto.createECDH('secp256k1');
    const pubKey = ecdh.generateKeys('hex');
    const res = await fetch(
      `${testConfig.server}/burncontent/${burnId}/0x${pubKey}`,
    );
    assert.strictEqual(res.status, 404);
  });

  it('Burn not found', async () => {
    const ecdh = crypto.createECDH('secp256k1');
    const pubKey = ecdh.generateKeys('hex');
    const res = await fetch(
      `${testConfig.server}/burncontent/${data.banksyBurn}/0x${pubKey}`,
    );
    assert.strictEqual(res.status, 404);
  });
});
