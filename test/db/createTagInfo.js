import path from 'path';
import fs from 'fs';
import assert from 'assert';

import sql from '../../utils/db.js';

import imgSvc from '../../services/ImgService.js';
import tagSvc from '../../services/TagService.js';
import config from '../../config.js';

import hashfile from '../helpers/hashfile.js';

describe('Tag info creation', () => {
  it('creates info for a tag', async () => {
    const src = path.join(config.asset.folder, 'private', '1', 'balloon.jpg');
    const createParam = {
      name: 'Collection liberty',
      dns: 'wallburners.art',
      description: {
        en: 'Liberty in the street',
        fr: 'La liberte dans la rue',
      },
      url: 'https://liberty.fr',
      dropdate: new Date('2222-02-14'),
    };
    const tagInfo = await tagSvc.createTagInfo('liberty', createParam);
    const [rows] = await sql.query('SELECT * FROM tag WHERE tag="liberty"');
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].name, createParam.name);
    assert.strictEqual(
      rows[0].description,
      JSON.stringify(createParam.description),
    );
    assert.strictEqual(rows[0].url, createParam.url);
    assert.strictEqual(
      rows[0].drop_date.getTime() / 1000,
      Math.floor(createParam.dropdate.getTime() / 1000),
    );
    assert.strictEqual(tagInfo.tag, 'liberty');
    assert.strictEqual(tagInfo.name, createParam.name);
    assert.strictEqual(tagInfo.dns, 'wallburners.art');
    assert.strictEqual(tagInfo.description.en, createParam.description.en);
    assert.strictEqual(tagInfo.description.fr, createParam.description.fr);
    assert.strictEqual(tagInfo.url, createParam.url);
    assert.strictEqual(
      tagInfo.droptimestamp,
      createParam.dropdate.getTime() / 1000,
    );
    await imgSvc.setTagImg('giga.art', 'liberty', fs.createReadStream(src));
    const mainImageHash = await hashfile(path.join(
      config.asset.folder,
      'img',
      'tag',
      'giga.art',
      'liberty.jpg',
    ));
    // Expected value was calculated after visualizing result
    assert.strictEqual(
      mainImageHash,
      'f3c409ac5763611314d70c7aa3e4f882e58e6735a98d02f2b8e384ece5100168',
    );
  });

  it('creates tag info with minimal data', async () => {
    const createParam = { dns: 'wallburners.art' };
    const tagInfo = await tagSvc.createTagInfo('liberty', createParam);
    const [rows] = await sql.query('SELECT * FROM tag WHERE tag="liberty"');
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].name, 'liberty');
    assert.strictEqual(rows[0].description, '{}');
    assert.strictEqual(rows[0].url, null);
    assert.strictEqual(rows[0].drop_date, null);
    assert.strictEqual(tagInfo.tag, 'liberty');
    assert.strictEqual(tagInfo.name, 'liberty');
    assert.strictEqual(tagInfo.url, undefined);
    assert.strictEqual(tagInfo.droptimestamp, undefined);
  });

  it('Second create fails with already exist', async () => {
    const createParam = { dns: 'wallburners.art' };
    await tagSvc.createTagInfo('liberty', createParam);
    try {
      await tagSvc.createTagInfo('liberty', createParam);
      assert.fail('Should not be able to create tag twice');
    } catch (err) {
      assert.strictEqual(err.code, 'ER_DUP_ENTRY');
    }
  });

  it('Can create same tag on two domains', async () => {
    const createParam = { dns: 'wallburners.art' };
    await tagSvc.createTagInfo('liberty', createParam);
    createParam.dns = 'perrotin.com';
    await tagSvc.createTagInfo('liberty', createParam);
  });

  afterEach(async () => {
    await sql.query('DELETE FROM tag WHERE tag IN ("liberty")');
  });
});
