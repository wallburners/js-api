import assert from 'assert';

import tagSvc from '../../services/TagService.js';

describe('getTagInfo', () => {
  it('gets info collection without drop date', async () => {
    const tag = await tagSvc.getTagInfo(
      'collection',
      'wallburners.art',
    );
    assert.strictEqual(tag.tag, 'collection');
    assert.strictEqual(tag.dns, 'wallburners.art');
    assert.strictEqual(tag.name, 'La collection');
    assert.strictEqual(tag.url, 'https://lacollection.io/');
    assert.match(tag.img, /http.*\/img\/tag\/wallburners.art\/collection.jpg/);
    assert.strictEqual(tag.description.en, 'The queen\'s collection');
    assert.strictEqual(tag.droptimestamp, undefined);
  });

  it('gets info collection with drop date', async () => {
    const tag = await tagSvc.getTagInfo(
      'collectionwithdropdate',
      'wallburners.art',
    );
    assert.strictEqual(tag.tag, 'collectionwithdropdate');
    assert.strictEqual(tag.name, 'Coming soon');
    assert.strictEqual(tag.url, undefined);
    assert.strictEqual(tag.description.fr, 'Ca vient, 2 minutes !!!');
    assert.strictEqual(tag.droptimestamp, 7952342400);
  });

  it('gets info collection with past drop date', async () => {
    const tag = await tagSvc.getTagInfo(
      'collectionwithpastdrop',
      'wallburners.art',
    );
    assert.strictEqual(tag.tag, 'collectionwithpastdrop');
    assert.strictEqual(tag.url, undefined);
    assert.strictEqual(tag.description.fr, 'C\'etait il y a longtemps ca');
    assert.strictEqual(tag.droptimestamp, undefined);
  });
});
