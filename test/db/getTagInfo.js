import assert from 'assert';

import tagSvc from '../../services/TagService.js';

describe('getTagInfo', () => {
  it('gets info collection without drop date', async () => {
    const tag = await tagSvc.getTagInfo('collection');
    assert.strictEqual(tag.tag, 'collection');
    assert.strictEqual(tag.name, 'La collection');
    assert.strictEqual(tag.url, 'https://lacollection.io/');
    assert.match(tag.img, /http.*\/img\/tag\/collection.jpg/);
    assert.strictEqual(tag.description.en, 'The queen\'s collection');
    assert.strictEqual(tag.droptimestamp, undefined);
  });

  it('gets info collection with drop date', async () => {
    const tag = await tagSvc.getTagInfo('collectionwithdropdate');
    assert.strictEqual(tag.tag, 'collectionwithdropdate');
    assert.strictEqual(tag.name, 'Coming soon');
    assert.strictEqual(tag.url, undefined);
    assert.strictEqual(tag.description.fr, 'Ca vient, 2 minutes !!!');
    assert.strictEqual(tag.droptimestamp, 2145916800);
  });

  it('gets info collection with past drop date', async () => {
    const tag = await tagSvc.getTagInfo('collectionwithpastdrop');
    assert.strictEqual(tag.tag, 'collectionwithpastdrop');
    assert.strictEqual(tag.url, undefined);
    assert.strictEqual(tag.description.fr, 'C\'etait il y a longtemps ca');
    assert.strictEqual(tag.droptimestamp, undefined);
  });
});
