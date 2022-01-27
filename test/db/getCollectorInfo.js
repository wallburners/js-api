import assert from 'assert';

import collectorSvc from '../../services/CollectorService.js';

describe('getCollectorInfo', () => {
  it('gets info about first collector', async () => {
    const id = 1;
    const collector = await collectorSvc.getCollectorById(id);
    assert.strictEqual(collector.id, 1);
    assert.strictEqual(
      collector.ethAddr,
      '0xf4e0c82e8ef18f6217d8589135fa4c671142da61',
    );
    assert.strictEqual(collector.name, 'Antoine');
    assert.strictEqual(collector.language, 'en');
    assert.strictEqual(collector.emailvalid, false);
    assert.strictEqual(collector.email, 'antoine@wallburners.art');
    assert.strictEqual(
      collector.description.en,
      'Highly-available, fault-tolerant low-latency technology exec',
    );
    assert.strictEqual(collector.social.instagram, 'ab_rtfm');
    assert.strictEqual(collector.tags.length, 3);
    assert.ok(collector.tags.includes('corsica'), 'missing tag corsica');
    assert.ok(collector.tags.includes('geek'), 'missing tag geek');
    assert.ok(collector.tags.includes('founder'), 'missing tag founder');
    assert.match(collector.img, /^http.*\/img\/collector\/1.jpg/);
    assert.strictEqual(collector.workscount, 2);
  });
});
