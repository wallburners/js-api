import assert from 'assert';

import { toReadable, toEuroCent, toWei } from '../../utils/currency.js';

describe('Currency presentation', () => {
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

describe('Currency conversion', () => {
  it('simple conversion', () => {
    const euroCent = toEuroCent('10000000000000000', 1789.34);
    assert.strictEqual(euroCent, 1789);
  });
  it('eurocent cannot be 0 even if very few wei', () => {
    const euroCent = toEuroCent(100, 1789.34);
    assert.strictEqual(euroCent, 1);
  });
  it('0 wei remains 0 eurocent', () => {
    const euroCent = toEuroCent(0, 1789.34);
    assert.strictEqual(euroCent, 0);
  });
  it('conversion with non representable rate', () => {
    const euroCent = toEuroCent('1000000000000000000', 2061.78);
    assert.strictEqual(euroCent, 206178);
  });
  it('conversion with non representable rate as string', () => {
    const euroCent = toEuroCent('1000000000000000000', '2061.78');
    assert.strictEqual(euroCent, 206178);
  });
  it('simple conversion to wei', () => {
    const weiLow = toWei(1789, 1 / 1789.34);
    const weiHigh = toWei(1790, 1 / 1789.34);
    assert.ok(weiLow < 10000000000000000n);
    assert.ok(weiHigh > 10000000000000000n);
  });
});
