import fetch from 'node-fetch';
import assert from 'assert';

import testConf from '../config.js';

describe('Artwork', () => {
  describe('Get public info', () => {
    it('gets info for Banksy artwork wihtout being logged', async () => {
      const response = await fetch(`${testConf.server}/work/1`);
      const data = await response.json();
      assert.strictEqual(response.ok, true);
      assert.strictEqual(data.name, 'Girl with Balloon');
    });
  });
});
