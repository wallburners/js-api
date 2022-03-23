import assert from 'assert';
import fetch from 'node-fetch';
import { createHash } from 'crypto';

import testConf from '../config.js';

describe('QR code', () => {
  it('gets QR code for simple link', async () => {
    const res = await fetch(
      `${testConf.server}/qr?d=https%3A%2F%2Fwallburners.art%2Fedition%2F16`,
    );
    assert.strictEqual(res.status, 200);
    const hash = createHash('sha256');
    hash.setEncoding('hex');
    res.body.pipe(hash).on('finish', () => {
      assert.strictEqual(
        hash.read(),
        '4a4d25d1ec5fa86f47881dbc113b6caf192dce9362b0991c79bbfc6651494de9',
      );
    });
  });
});
