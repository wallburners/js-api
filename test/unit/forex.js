import assert from 'assert';

import fiatPriceSvc from '../../services/FiatPriceService.js';

describe('ETH to EUR conversion', () => {
  it('basic test', async () => {
    const euro = await fiatPriceSvc.getEuroCentPrice('1100000000000000000');
    assert.ok(euro > 44000, 'Bug or ETH < 400 EUR');
    assert.ok(euro < 880000, 'Bug or ETH > 8000 EUR');
  });
});
