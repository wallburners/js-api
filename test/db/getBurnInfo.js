const assert = require('assert');
const burnSvc = require('../../services/BurnService');
const mysql = require('../../utils/db');

describe('getBurnInfo', function() {
  describe('#basic data retrieval', function() {
    it('gets info about girl w balloon', async function() {
      const id = '0x00000000000000000000000000000000' +
          '00000000000000000000000000000001';
      const burnBalloon = await burnSvc.getBurnInfo(id);
      assert.equal(burnBalloon.id, 1);
      assert.equal(burnBalloon.editions[0].total, 1);
      const burn = burnBalloon.editions[0].burns[0];
      assert.equal(burn.id, id.toLowerCase());
      assert.equal(burn.rank, '1/1');
      assert.equal(burn.status, 'for-sale');
      assert.equal(burnBalloon.artists[0].name, 'Banksy');
      assert.equal(burnBalloon.artists[0].id, 1);
      assert.equal(burnBalloon.artists[0].tags.length, 0);
    });
  });
});

after(() => {
  mysql.end();
});
