import assert from 'assert';
import { spawnSync } from 'child_process';

import sql from '../../utils/db.js';
import artworkSvc from '../../services/ArtworkService.js';

describe('Running createAEB script', () => {
  it('creates artwork, edition and burn', async () => {
    const [[{ id }]] = await sql.query('SELECT MAX(id) id FROM artwork');
    spawnSync(
      'node',
      ['scripts/createAEB.js', 'sample-metadata/artworks/ladyk-demo/'],
      { stdio: 'inherit' },
    );
    const work = await artworkSvc.getArtworkById(id + 1);
    assert.strictEqual(work.name, 'Lady K - demo');
    assert.strictEqual(work.lat, 48.9492670);
    assert.strictEqual(work.editions.length, 1);
    assert.strictEqual(work.editions[0].burns.length, 1);
    const [rowsPB] = await sql.query(
      'SELECT * FROM pending_burn WHERE artwork_id=?',
      [id + 1],
    );
    assert.strictEqual(rowsPB.length, 1);
  }).timeout(10000);
});
