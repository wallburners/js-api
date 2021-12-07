import assert from 'assert';

import sql from '../../utils/db.js';

import rowCount from '../helpers/rowCount.js';

import editionSvc from '../../services/EditionService.js';

describe('Edition tests', async () => {
  it('Creates an edition.', async () => {
    const countBefore = await rowCount('edition');
    const editionId = await editionSvc.createEdition({
      artworkId: 2,
      name: 'Another edition',
      description: { fr: 'Edition en français', en: 'English edition' },
    });
    const countAfter = await rowCount('edition');
    assert.strictEqual(countAfter, countBefore + 1);
    const [rows] = await sql.query(
      'SELECT * FROM edition WHERE id=?', [editionId],
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].artwork_id, 2);
    // assert.strictEqual(rows[0].name, 'Another edition');
    const desc = JSON.parse(rows[0].description);
    assert.strictEqual(desc.fr, 'Edition en français');
    assert.strictEqual(desc.en, 'English edition');
  });
});
