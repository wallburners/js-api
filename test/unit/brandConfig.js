import assert from 'assert';

import getConfig from '../../resources/brand-config.js';

describe('Brand config retrieval', () => {
  it('Simple case', () => {
    const fromWB = getConfig('wallburners.art', 'mailfrom');
    assert.strictEqual(fromWB, 'support@wallburners.art');
  });

  it('Cleans dns before retrieval', () => {
    const fromWB = getConfig('pp.wallburners.art', 'mailfrom');
    assert.strictEqual(fromWB, 'support@wallburners.art');
  });
});
