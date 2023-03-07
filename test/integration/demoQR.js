import assert from 'assert';
import fetch from 'node-fetch';

import testConf from '../config.js';

describe('Demo QR code for first edition', () => {
  it('The demo is a redirect to the QR code builder', async () => {
    const res = await fetch(
      `${testConf.root}/demoQRCode`,
      { redirect: 'manual' },
    );
    assert.strictEqual(res.status, 302);
    assert.match(res.headers.get('location'), /\/api\/v2\/qr\?d=Please%20sign/);
  });
});
