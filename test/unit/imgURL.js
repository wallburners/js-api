import assert from 'assert';

import assetSvc from '../../services/ImgService.js';

describe('URLs for img', () => {
  it('URL for tag img are encoded', () => {
    const url = assetSvc.tagImg('collection liberte');
    assert.match(url, /collection%20liberte.jpg$/);
  });
});
