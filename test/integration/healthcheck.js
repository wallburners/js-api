import assert from 'assert';
import fetch from 'node-fetch';

import config from '../../config.js';

describe('healthcheck', () => {
  it('Checks health at root', async () => {
    const res = await fetch(`${config.rootURL}/`);
    assert.strictEqual(res.status, 200);
    const body = await res.text();
    assert.match(body, /Got 1 rows./);
    assert.match(body, /Burn op role is 0xc7ce8aacd127e1501eddfe/);
  });
});
