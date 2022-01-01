import assert from 'assert';

import collectorSvc from '../../services/CollectorService.js';

describe('Collector social media', () => {
  it('sets linkedin of first collector', async () => {
    const id = 1;
    const collector = await collectorSvc.setSocialMedia(
      id,
      'linkedin',
      'gerard.oogle',
    );
    assert.strictEqual(collector.id, 1);
    assert.strictEqual(collector.email, 'antoine@wallburners.art');
    assert.strictEqual(collector.social.instagram, 'ab_rtfm');
    assert.strictEqual(collector.social.linkedin, 'gerard.oogle');
  });

  it('updates (twice) linkedin of first collector', async () => {
    const id = 1;
    let collector = await collectorSvc.setSocialMedia(
      id,
      'linkedin',
      'antoine.bonavita',
    );
    assert.strictEqual(collector.social.instagram, 'ab_rtfm');
    assert.strictEqual(collector.social.linkedin, 'antoine.bonavita');
    collector = await collectorSvc.setSocialMedia(
      id,
      'linkedin',
      'antoine.bonavita',
    );
    assert.strictEqual(collector.social.instagram, 'ab_rtfm');
    assert.strictEqual(collector.social.linkedin, 'antoine.bonavita');
  });

  it('deletes linkedin of first collector', async () => {
    const id = 1;
    const collector = await collectorSvc.removeSocialMedia(
      id,
      'linkedin',
    );
    assert.strictEqual(collector.social.instagram, 'ab_rtfm');
    assert.strictEqual(collector.social.linkedin, undefined);
  });
});
