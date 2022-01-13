import assert from 'assert';

import curatorSvc from '../../services/CuratorService.js';

describe('getCuratorInfo', () => {
  it('gets info about curator 1', async () => {
    const id = 1;
    const curator = await curatorSvc.getCuratorById(id);
    assert.strictEqual(curator.id, 1);
    assert.strictEqual(curator.name, 'Pest control');
    assert.strictEqual(
      curator.description.en,
      'The only organisation allowed to cure **Banksy** work',
    );
    assert.deepStrictEqual(curator.social, {});
    assert.strictEqual(curator.tags.length, 0);
    assert.match(curator.img, /^http.*\/img\/curator\/1.jpg/);
    assert.strictEqual(curator.worksCount, 1);
  });
});
