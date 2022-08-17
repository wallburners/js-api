import path from 'path';
import fs from 'fs';
import assert from 'assert';

import sql from '../../utils/db.js';
import assetSvc from '../../services/AssetService.js';
import artworkSvc from '../../services/ArtworkService.js';
import config from '../../config.js';

import hashfile from '../helpers/hashfile.js';
import data from '../helpers/data.js';

describe('Artwork creation', () => {
  it('creates an artwork', async () => {
    const src = path.join(config.asset.folder, 'private/1', 'balloon.jpg');
    const birthDate = new Date();
    const dropDate = new Date('2022-02-14');
    const createParam = {
      name: 'New artwork',
      rawdescription: {
        en: 'An english artwork',
        fr: 'Une oeuvre d\'art a la francaise',
      },
      lat: 40.7128567,
      long: -74.0060567,
      timestamp: birthDate.getTime() / 1000,
      droptimestamp: dropDate.getTime() / 1000,
      contractid: data.wbCId,
    };
    const newId = await artworkSvc.createArtwork(createParam);
    const [rows] = await sql.query('SELECT * FROM artwork WHERE id=?', [newId]);
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].name, createParam.name);
    assert.strictEqual(
      rows[0].description,
      JSON.stringify(createParam.rawdescription),
    );
    assert.strictEqual(rows[0].latitude, Math.floor(createParam.lat * 1e7));
    assert.strictEqual(rows[0].longitude, Math.floor(createParam.long * 1e7));
    assert.strictEqual(
      rows[0].birth.getTime() / 1000,
      Math.floor(birthDate.getTime() / 1000),
    );
    assert.strictEqual(
      rows[0].drop_date.getTime(),
      dropDate.getTime(),
    );
    await assetSvc.setArtworkImg(newId, fs.createReadStream(src));
    await assetSvc.setShortArtworkImg(newId, fs.createReadStream(src));
    const mainImageHash = await hashfile(path.join(
      config.asset.folder,
      'img',
      'artwork',
      `${newId}.jpg`,
    ));
    // Expected value was calculated after visualizing result
    assert.strictEqual(
      mainImageHash,
      '1e7034017f815aaca05a0fdba841cbcbb95253b55616b635bad848487cdd7149',
    );
    const smallImageHash = await hashfile(path.join(
      config.asset.folder,
      'img',
      'artwork',
      `${newId}-list.jpg`,
    ));
    // Expected value was calculated after visualizing thumbnail once.
    assert.strictEqual(
      smallImageHash,
      '808f77f9085663818e5ba75960b6f57a77373fc34ecaddc04a134ac70855df78',
    );
  });
});
