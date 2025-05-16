import assert from 'assert';

import fiatPriceSvc from '../../services/FiatPriceService.js';

describe('ETH/POL to EUR conversion', () => {
  it('ETH test', async () => {
    // 1.1 ETH
    const euro = await fiatPriceSvc.getEuroCentPrice(
      '1100000000000000000',
      'ETH',
    );
    assert.ok(euro > 44000, 'Bug or ETH < 400 EUR');
    assert.ok(euro < 8800000, 'Bug or ETH > 80000 EUR');
  });
  it('POL test', async () => {
    // 1000 POL
    const euro = await fiatPriceSvc.getEuroCentPrice(
      '1000000000000000000000',
      'POL',
    );
    assert.ok(euro > 100, 'Bug or POL < 0.001 EUR');
    assert.ok(euro < 2000000, 'Bug or POL > 20 EUR');
  });
});
