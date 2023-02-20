import assert from 'assert';

import cleanPlatform from '../../utils/cleanPlatform.js';

describe('Cleaning platform', () => {
  it('dev', () => {
    const clean = cleanPlatform('dev.wallburners.art');
    assert.strictEqual(clean, 'wallburners.art');
  });

  it('dev03', () => {
    const clean = cleanPlatform('dev03.wallburners.art');
    assert.strictEqual(clean, 'wallburners.art');
  });

  it('int', () => {
    const clean = cleanPlatform('int.wallburners.art');
    assert.strictEqual(clean, 'wallburners.art');
  });

  it('preprod', () => {
    const clean = cleanPlatform('pp.personalnft.io');
    assert.strictEqual(clean, 'personalnft.io');
  });

  it('prod', () => {
    const clean = cleanPlatform('wallburners.art');
    assert.strictEqual(clean, 'wallburners.art');
  });

  it('99cams', () => {
    const clean = cleanPlatform('mp.99cameras.club');
    assert.strictEqual(clean, '99cameras.club');
  });
});
