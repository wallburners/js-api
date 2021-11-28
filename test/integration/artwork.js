const fetch = require('node-fetch');
const assert = require('assert');

const testConf = require('../config');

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
