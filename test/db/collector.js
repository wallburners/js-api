import assert from 'assert';

import collectorSvc from '../../services/CollectorService.js';

describe('Collector updates', () => {
  it('new description translation to collector 1 and remove it', async () => {
    const id = 1;
    let collector = await collectorSvc.updateCollector(
      id,
      { description: { ru: undefined } },
    );
    assert.strictEqual(collector.id, 1);
    assert.strictEqual(collector.description.ru, undefined);
    collector = await collectorSvc.updateCollector(
      id,
      { description: { ru: 'menya zovut Anton' } },
    );
    assert.strictEqual(collector.description.ru, 'menya zovut Anton');
    collector = await collectorSvc.updateCollector(
      id,
      { description: { ru: undefined } },
    );
  });
});
