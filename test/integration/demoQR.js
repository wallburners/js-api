import assert from 'assert';
import fetch from 'node-fetch';

import testConf from '../config.js';

import data from '../helpers/data.js';

describe('Demo QR code for first edition', () => {
  it('The demo is a redirect ot the QR code builder', async () => {
    const res = await fetch(
      `${testConf.root}/demoQRCode`,
      { redirect: 'manual' },
    );
    assert.strictEqual(res.status, 302);
    console.log(res.headers.get('location'));
    const re = new RegExp(
      `^/api/v2/qr\\?d=Please%20sign.*${data.banksyBurn}$`,
    );
    assert.match(res.headers.get('location'), re);
  });
});
