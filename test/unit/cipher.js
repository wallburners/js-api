import assert from 'assert';

import cipher from '../../utils/cipher.js';

const SECRET = Buffer.from(
  'FL4PcS2mrIzF8HFQCAJ907nnAd1tI7xP4eT4b47JLNs=',
  'base64',
);

describe('Cipher', () => {
  it('basic test back and forth', () => {
    const msg = `Any message would do, but change it for fun ${Date.now()}`;
    const encrypted = cipher.crypt(msg, SECRET);
    const decrypted = cipher.decrypt(encrypted, SECRET);
    assert.strictEqual(decrypted, msg);
  });
});
