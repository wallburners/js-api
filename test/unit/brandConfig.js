import assert from 'assert';

import { getConfig, appIDs } from '../../resources/brand-config.js';

describe('Brand config retrieval', () => {
  it('Simple case', () => {
    const fromWB = getConfig('wallburners.art', 'mailfrom');
    assert.strictEqual(fromWB, 'support@wallburners.art');
  });

  it('Cleans dns before retrieval', () => {
    const fromWB = getConfig('pp.wallburners.art', 'mailfrom');
    assert.strictEqual(fromWB, 'support@wallburners.art');
  });

  it('Default value', () => {
    const artist = getConfig('pp.citron.xyz', 'artistLabelForERC721meta');
    assert.strictEqual(artist, 'Artists');
    const brand = getConfig('pp.99cameras.club', 'artistLabelForERC721meta');
    assert.strictEqual(brand, 'Brand');
  });
});

describe('List of AppIDs', () => {
  it('Contains personalNFT', () => {
    assert.ok(appIDs.includes('WD89548SXV.io.personalnft.view'));
  });
});
