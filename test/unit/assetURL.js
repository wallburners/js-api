import assert from 'assert';

import assetSvc from '../../services/AssetService.js';

describe('URLs for assets', () => {
  it('URL for tag img are encoded', () => {
    const url = assetSvc.tagImg('collection liberte');
    assert.match(url, /collection%20liberte.jpg$/);
  });
});
