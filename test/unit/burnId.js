import assert from 'assert';

import Burn from '../../models/Burn.js';

describe('burnID conversions', () => {
  it('converts from numbers', () => {
    let burnId;
    burnId = Burn.toBurnId(1, 1);
    assert.strictEqual(
      burnId,
      '0x0000000000000000000000000000000000000000000000000000000100000001',
    );
    burnId = Burn.toBurnId(4294967297);
    assert.strictEqual(
      burnId,
      '0x0000000000000000000000000000000000000000000000000000000100000001',
    );
  });

  it('converts from string', () => {
    let burnId;
    burnId = Burn.toBurnId('0x100000001');
    assert.strictEqual(
      burnId,
      '0x0000000000000000000000000000000000000000000000000000000100000001',
    );
    burnId = Burn.toBurnId('8589934616');
    assert.strictEqual(
      burnId,
      '0x0000000000000000000000000000000000000000000000000000000200000018',
    );
    burnId = Burn.toBurnId(
      '0x0000000000000000000000000000000000000000000000000000000100000001',
    );
    assert.strictEqual(
      burnId,
      '0x0000000000000000000000000000000000000000000000000000000100000001',
    );
  });

  it('converts from buffer', () => {
    const burnId = Burn.toBurnId(Buffer.from([0, 1, 0, 0, 0, 1]));
    assert.strictEqual(
      burnId,
      '0x0000000000000000000000000000000000000000000000000000000100000001',
    );
  });

  it('converts from bigint', () => {
    const burnId = Burn.toBurnId(18446744073709551617n);
    assert.strictEqual(
      burnId,
      '0x0000000000000000000000000000000000000000000000010000000000000001',
    );
  });

  it('converts from tokenId', () => {
    const { editionId, rank } = Burn.fromBurnId(
      '0x000000000000000000000000000000000000000000000000000000ff00000031',
    );
    assert.strictEqual(editionId, '255');
    assert.strictEqual(rank, 49);
  });
});
