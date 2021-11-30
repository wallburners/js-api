import assert from 'assert';
import fetch from 'node-fetch';

import data from '../helpers/data.js';

import testConf from '../config.js';

describe('Burn', () => {
  describe('Get public info', () => {
    it('gets info for Banksy burn wihtout being logged', async () => {
      const response = await fetch(
        `${testConf.server}/burn/${data.banksyEdition}/${data.banksyRank}`,
      );
      assert.strictEqual(response.status, 200);
      const body = await response.json();
      assert.strictEqual(body.name, 'Girl with Balloon');
    });
  });
});
