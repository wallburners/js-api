const assert = require('assert');
const burnSvc = require('../../services/BurnService');
const data = require('../helpers/data');

describe('getBurnInfo', () => {
  it('gets info about girl w balloon', async () => {
    const id = data.banksyBurn;
    const burnBalloon = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank,
    );
    assert.strictEqual(burnBalloon.id, 1);
    assert.strictEqual(burnBalloon.editions[0].total, 1);
    assert.strictEqual(burnBalloon.editions[0].id, '1');
    const burn = burnBalloon.editions[0].burns[0];
    assert.strictEqual(burn.id, id.toLowerCase());
    assert.strictEqual(burn.rank, 1);
    assert.strictEqual(burn.status, 'for-sale');
    assert.strictEqual(burnBalloon.artists[0].name, 'Banksy');
    assert.strictEqual(burnBalloon.artists[0].id, 1);
    assert.strictEqual(burnBalloon.artists[0].tags.length, 2);
  });
});
