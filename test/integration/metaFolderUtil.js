import assert from 'assert';

import { setMetaDNS } from '../../scripts/metaFolderUtil.js';

describe('DNS extraction from meta', () => {
  it('OK on wallburners', async () => {
    const meta = { dns: 'wallburners.art' };
    await setMetaDNS(meta);
    assert.strictEqual(meta.dns, 'wallburners.art');
  });

  it('OK on dev.wallburners', async () => {
    const meta = { dns: 'dev.wallburners.art' };
    await setMetaDNS(meta);
    assert.strictEqual(meta.dns, 'wallburners.art');
  });

  it('none is wallburners', async () => {
    const meta = {};
    await setMetaDNS(meta);
    assert.strictEqual(meta.dns, 'wallburners.art');
  });

  it('Unknow dns throws exception', async () => {
    try {
      const meta = { dns: 'no.such.domain' };
      await setMetaDNS(meta);
      assert.fail('Unkwnon domain should throw exception');
    } catch (err) {
      assert.match(err.message, /invalid/i);
    }
  });
});
