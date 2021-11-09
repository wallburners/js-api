const assert = require('assert');
const collectorSvc = require('../../services/CollectorService');
const sql = require('../../utils/db');

describe('getCollectorInfo', function() {
  describe('#basic data retrieval', function() {
    it('gets info about first collector', async function() {
      const id = 1;
      const collector = await collectorSvc.getCollectorById(id);
      assert.equal(collector.id, 1);
      assert.equal(collector.eth_addr,
                   '0xf4e0c82e8ef18f6217d8589135fa4c671142da61');
      assert.equal(collector.name, 'Antoine');
      assert.equal(collector.description.en,
              'Highly-available, fault-tolerant low-latency technology exec');
      assert.equal(collector.social.insta, 'ab_rtfm');
      assert.equal(collector.tags.length, 3);
      assert.ok(collector.tags.includes('corsica'), 'missing tag corsica');
      assert.ok(collector.tags.includes('geek'), 'missing tag geek');
      assert.ok(collector.tags.includes('founder'), 'missing tag founder');
      assert.match(collector.img, /^.*\/collector\/img\/1.jpg/);
    });
  });
});

after(() => {
  sql.end();
});
