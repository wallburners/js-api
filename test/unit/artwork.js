import assert from 'assert';

import { Artwork } from '../../models/Artwork.js';
import Edition from '../../models/Edition.js';
import Burn from '../../models/Burn.js';

describe('Artwork', () => {
  it('price tags on burns', () => {
    const artwork = new Artwork({
      artwork_id: 1,
      name: 'artwork1',
      latitude: 123456,
      longitude: 345678,
      birth: new Date(),
      like_count: 3,
      artists: '[{"name": "gerard", "worksCount": "3", "id": 7}]',
      curators: null,
      tags: null,
      artwork_description: '{"en": "description in english"}',
      stats: null,
      drop_date: null,
    });
    const edition = new Edition({
      edition_id: 1,
      edition_name: null,
      edition_description: '{"en": "tech details in english"}',
    });
    const burn1 = new Burn({
      nft_id: '0x0000000000000000000000000000000000000000000000000000000100000001',
      wei_price: '200000000000000',
      rank: 1,
      collector: null,
    });
    const burn2 = new Burn({
      nft_id: '0x0000000000000000000000000000000000000000000000000000000100000002',
      wei_price: '10000000000000',
      rank: 2,
      collector: null,
    });
    artwork.editions = [edition];
    edition.burns = [burn1, burn2];
    artwork.setPriceTags();
    assert.strictEqual(artwork.pricetag, '0.00001 - 0.0002 ETH');
  });
});
