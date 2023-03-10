import assert from 'assert';
import fetch from 'node-fetch';

import testConf from '../config.js';

describe('Apple app site domain file', () => {
  it('Wallburners', async () => {
    const res = await fetch(
      `${testConf.root}/.well-known/apple-app-site-association`,
      { headers: { host: 'xfer.wallburners.art' } },
    );
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.applinks.details[0].paths[0], '/transfer/*');
    assert.strictEqual(
      data.applinks.details[0].components[0]['/'],
      '/transfer/*',
    );
    assert.strictEqual(
      data.applinks.details[0].appIDs[0],
      'WD89548SXV.art.wallburners.view',
    );
  });

  it('99 cameras club', async () => {
    const res = await fetch(
      `${testConf.root}/.well-known/apple-app-site-association`,
      { headers: { host: 'xfer.mp.99cameras.club' } },
    );
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(
      data.applinks.details[0].appIDs[0],
      'WD89548SXV.club.ninetyninecameras.view',
    );
  });
});
