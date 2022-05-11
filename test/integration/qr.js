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
        '4c7d411e0048a3ee6110bcd66996d97deaf9d63be17a8fda727f9c93b7ddb424',
      );
    });
  });
});
