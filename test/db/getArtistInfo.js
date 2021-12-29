import assert from 'assert';

import artistSvc from '../../services/ArtistService.js';

describe('getArtistInfo', () => {
  it('gets info first artist', async () => {
    const id = 1;
    const artist = await artistSvc.getArtistById(id);
    assert.strictEqual(artist.id, 1);
    assert.strictEqual(artist.name, 'Banksy');
    assert.match(
      artist.description.en,
      /Banksy is a pseudonymous England-based.*stenciling technique./,
    );
    assert.strictEqual(artist.social.length, 0);
    assert.strictEqual(artist.tags.length, 2);
    assert.ok(artist.tags.includes('anonymous'), 'missing tag anonymous');
    assert.ok(artist.tags.includes('england'), 'missing tag england');
    assert.match(artist.img, /^http.*\/img\/artist\/1.jpg/);
    assert.strictEqual(artist.worksCount, 1);
  });
});
