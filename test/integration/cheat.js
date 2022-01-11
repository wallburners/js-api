import assert from 'assert';
import fetch from 'node-fetch';

import config from '../../config.js';
import testConf from '../config.js';

describe('Cheat methods', () => {
  it('creates burn and send it to wallet', async () => {
    if (['int', 'dev'].includes(config.env)) {
      const destWallet = '0xA6995eF8EC0bFF30659769f37ed0d57472a981aF';
      const response = await fetch(
        `${testConf.root}/cheat/sendburn/${destWallet}`,
      );
      assert.strictEqual(response.status, 200);
      const body = await response.text();
      assert.ok(
        body.includes('Transfer done !'),
        `Transfer not done:\n${body}`,
      );
    }
  }).timeout(40000);
});
