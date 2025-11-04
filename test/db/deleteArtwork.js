import assert from 'assert';

import sql from '../../utils/db.js';
import artworkSvc from '../../services/ArtworkService.js';
import burnSvc from '../../services/BurnService.js';
import editionSvc from '../../services/EditionService.js';
import tagSvc from '../../services/TagService.js';

import data from '../helpers/data.js';

describe('Artwork deletion', () => {
  it('cannot delete artwork with minted burns', async () => {
    try {
      await artworkSvc.deleteArtwork(data.banksyWork);
      assert.fail('Should not delete an artwork with minted NFT');
    } catch (e) {
      assert.ok(
        e instanceof artworkSvc.UndeletableArtworkHasNFTError,
        'Should fail with UndeletableArtworkHasNFTError',
      );
    }
  });

  it('delete everything when deleting artwork', async () => {
    const tag = 'delete-artwork-tag';
    const artworkId = await artworkSvc.createArtwork({
      name: 'Test deletion artwork',
      rawdescription: {},
      lat: 49.5086000,
      long: 0.1169000,
      timestamp: new Date('2021-01-01').getTime() / 1000,
      droptimestamp: new Date('2222-02-22').getTime() / 1000,
      contractid: data.wbCId,
    });
    await tagSvc.addArtworkTag(artworkId, tag);
    const editionId = await editionSvc.createEdition({ artworkId, description: {} });
    const rank = await burnSvc.createBurn(editionId);
    await burnSvc.onSale(editionId, rank, '2000000000000', null, null);
    await artworkSvc.deleteArtwork(artworkId);
    const [rows] = await sql.query(
      'SELECT id FROM artwork WHERE id=?',
      [artworkId],
    );
    assert.strictEqual(rows.length, 0);
  });
});
