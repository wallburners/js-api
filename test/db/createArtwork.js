import path from 'path';
import fs from 'fs';
import assert from 'assert';

import sql from '../../utils/db.js';
import assetSvc from '../../services/AssetService.js';
import artworkSvc from '../../services/ArtworkService.js';
import config from '../../config.js';

import hashfile from '../helpers/hashfile.js';

describe('Artwork creation', () => {
  it('creates an artwork', async () => {
    const src = path.join(config.asset.folder, 'private/1', 'balloon.jpg');
    const createParam = {
      name: 'New artwork',
      description: {
        en: 'An english artwork',
        fr: 'Une oeuvre d\'art a la francaise',
      },
      latitude: 407128567,
      longitude: -740060567,
      birth: new Date(),
      dropdate: new Date('2022-02-14'),
    };
    const newId = await artworkSvc.createArtwork(createParam);
    const [rows] = await sql.query('SELECT * FROM artwork WHERE id=?', [newId]);
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].name, createParam.name);
    assert.strictEqual(
      rows[0].description,
      JSON.stringify(createParam.description),
    );
    assert.strictEqual(rows[0].latitude, createParam.latitude);
    assert.strictEqual(rows[0].longitude, createParam.longitude);
    assert.strictEqual(
      rows[0].birth.getTime() / 1000,
      Math.floor(createParam.birth.getTime() / 1000),
    );
    assert.strictEqual(
      rows[0].drop_date.getTime(),
      createParam.dropdate.getTime(),
    );
    await assetSvc.setArtworkImg(newId, fs.createReadStream(src));
    await assetSvc.setShortArtworkImg(newId, fs.createReadStream(src));
    const mainImageHash = await hashfile(path.join(
      config.asset.folder, 'img', 'artwork', `${newId}.jpg`,
    ));
    // Expected value was calculated after visualizing result
    assert.strictEqual(
      mainImageHash,
      '4f3ad8383913ab2e5850bb505113fe02a3caed17bc0ba78a4960e49d4482a8b0',
    );
    const smallImageHash = await hashfile(path.join(
      config.asset.folder, 'img', 'artwork', `${newId}-list.jpg`,
    ));
    // Expected value was calculated after visualizing thumbnail once.
    assert.strictEqual(
      smallImageHash,
      '7f26a9899c0e748a24f8c3dc951f1b6f34c0d9ad79ce22325771a6e265593ffd',
    );
  });
});
