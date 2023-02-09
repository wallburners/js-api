import assert from 'assert';

import toReadable from '../../utils/currency.js';

describe('Currency', () => {
  it('1.01 EUR', () => {
    const readable = toReadable(101, 2);
    assert.strictEqual(readable, '1.01');
  });

  it('0.01 EUR', () => {
    const readable = toReadable('1', 2);
    assert.strictEqual(readable, '0.01');
  });

  it('7 EUR', () => {
    const readable = toReadable('700', 2);
    assert.strictEqual(readable, '7');
  });

  it('1 ETH', () => {
    const readable = toReadable('1000000000000000000', 18);
    assert.strictEqual(readable, '1');
  });

  it('1.7 milli ETH', () => {
    const readable = toReadable('1700000000000000', 18);
    assert.strictEqual(readable, '0.0017');
  });

  it('0015000000000000000000 wei', () => {
    const readable = toReadable('0015000000000000000000');
    assert.strictEqual(readable, '15');
  });
});
