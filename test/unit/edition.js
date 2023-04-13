import assert from 'assert';

import Edition from '../../models/Edition.js';

function editionRow(override) {
  return {
    edition_id: 1,
    dns: 'wallburners.art',
    total: 2,
    left: 1,
    edition_description: '{"en": "tech details in english"}',
    ...override,
  };
}

describe('Edition previews', () => {
  it('Previews are sorted : default then lexicographic', () => {
    const previews = [
      { type: 'video', name: '02_painting.mp4' },
      { type: 'img', name: '01_writing.png' },
      { type: 'default-img', name: 'main.jpg' },
    ];
    const edition = new Edition(editionRow({
      previews: JSON.stringify(previews),
    }));
    const ep = edition.exclusivepreviews;
    assert.match(ep[0].thumburl, /main.webp$/);
    assert.match(ep[1].thumburl, /01_writing.webp$/);
    assert.match(ep[2].thumburl, /02_painting.webp$/);
  });
});
