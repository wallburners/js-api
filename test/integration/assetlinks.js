import assert from 'assert';
import fetch from 'node-fetch';

import testConf from '../config.js';

describe('Android assetlinks.json', () => {
  it('Wallburners', async () => {
    const res = await fetch(
      `${testConf.root}/.well-known/assetlinks.json`,
      { headers: { host: 'xfer.wallburners.art' } },
    );
    assert.strictEqual(res.status, 200);
    assert.match(res.headers.get('Content-Type'), /^application\/json/);
    const [data] = await res.json();
    assert.strictEqual(data.target.package_name, 'art.wallburners.view');
    assert.strictEqual(data.target.namespace, 'android_app');
    assert.match(
      data.target.sha256_cert_fingerprints[0],
      /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/,
    );
  });

  it('99 cameras club', async () => {
    const res = await fetch(
      `${testConf.root}/.well-known/assetlinks.json`,
      { headers: { host: 'xfer.mp.99cameras.club' } },
    );
    assert.strictEqual(res.status, 200);
    const [data] = await res.json();
    assert.strictEqual(data.target.package_name, 'club.ninetyninecameras.view');
  });
});
