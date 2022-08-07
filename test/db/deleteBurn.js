import assert from 'assert';
import path from 'path';
import fs from 'fs';

import config from '../../config.js';

import sql from '../../utils/db.js';
import NotFoundError from '../../utils/NotFoundError.js';

import Burn from '../../models/Burn.js';

import burnSvc from '../../services/BurnService.js';
import artworkSvc from '../../services/ArtworkService.js';
import editionSvc from '../../services/EditionService.js';
import assetSvc from '../../services/AssetService.js';
import purgeBurnSvc from '../../services/PurgeBurnService.js';

import data from '../helpers/data.js';

describe('Burn deletion', () => {
  it('cannot delete burn already minted burns', async () => {
    try {
      await burnSvc.deleteBurn(data.banksyEdition, data.banksyRank);
      assert.fail('Should not delete a burn already minted');
    } catch (e) {
      assert.ok(
        e instanceof burnSvc.NFTExistsError,
        'Should fail with NFTExistsError',
      );
    }
  });

  it('cannot delete burn that does not exist', async () => {
    try {
      await burnSvc.deleteBurn(404404, 1);
      assert.fail('Should not delete a burn that does not exist');
    } catch (e) {
      assert.ok(
        e instanceof NotFoundError,
        'Should fail with NotFoundError',
      );
    }
  });

  it('Cannot delete if it changes rareness', async () => {
    const artworkId = await artworkSvc.createArtwork({
      name: 'Test deletion burn',
      rawdescription: {},
      lat: 49.5086000,
      long: 0.1169000,
      timestamp: new Date('2021-01-01').getTime() / 1000,
      droptimestamp: new Date('2222-02-22').getTime() / 1000,
    });
    const editionId = await editionSvc.createEdition({
      artworkId,
      description: {},
    });
    let rank = await burnSvc.createBurn(editionId);
    rank = await burnSvc.createBurn(editionId);
    try {
      await burnSvc.deleteBurn(editionId, rank);
      assert.fail('Should not delete a burn if it changes rareness');
    } catch (e) {
      assert.ok(
        e instanceof burnSvc.RarenessChangeError,
        'Should fail with RarenessChangeError',
      );
    }
  });

  it('Deletion deletes files', async () => {
    const artworkId = await artworkSvc.createArtwork({
      name: 'Test deletion burn',
      rawdescription: {},
      lat: 49.5086000,
      long: 0.1169000,
      timestamp: new Date('2021-01-01').getTime() / 1000,
      droptimestamp: new Date('2222-02-22').getTime() / 1000,
    });
    const editionId = await editionSvc.createEdition({
      artworkId,
      description: {},
    });
    await burnSvc.createBurn(editionId);
    await burnSvc.createBurn(editionId);
    const rank = await burnSvc.createBurn(editionId);
    const src = path.join(
      config.asset.folder,
      'private/2/1-certificat-authent.pdf',
    );
    await assetSvc.setAsset(
      editionId,
      'certificat-auth',
      fs.createReadStream(src),
      false,
      undefined,
      rank,
    );
    await burnSvc.deleteBurn(editionId, rank);
    const certFile = path.join(
      config.asset.folder,
      'private',
      editionId,
      `${rank}-certificat-auth.pdf`,
    );
    assert.ok(!fs.existsSync(certFile), 'Deleting burn deletes file');
    let [rows] = await sql.query(
      'SELECT * FROM burn WHERE edition_id=? AND rank=?',
      [editionId, rank],
    );
    assert.strictEqual(rows.length, 0);
    [rows] = await sql.query(
      'SELECT * FROM asset WHERE edition_id=? AND rank=?',
      [editionId, rank],
    );
    assert.strictEqual(rows.length, 0);
  });
});

describe('Purge unsold burns', () => {
  it('Out of five, keep 2 and only one on sale', async () => {
    const artworkId = await artworkSvc.createArtwork({
      name: 'Test deletion burn',
      rawdescription: {},
      lat: 49.5086000,
      long: 0.1169000,
      timestamp: new Date('2021-01-01').getTime() / 1000,
      droptimestamp: new Date('2222-02-22').getTime() / 1000,
    });
    const editionId = await editionSvc.createEdition({
      artworkId,
      description: {},
    });
    for (let i = 0; i < 5; i++) {
      // eslint-disable-next-line no-await-in-loop
      const rank = await burnSvc.createBurn(editionId);
      // eslint-disable-next-line no-await-in-loop
      await burnSvc.onSale(editionId, rank, 200000000000000000, null);
    }
    await purgeBurnSvc.purgeUnsold(editionId, 1);
    const [rows] = await sql.query(
      'SELECT rank, wei_price FROM burn WHERE edition_id=? ORDER BY rank',
      [editionId],
    );
    assert.strictEqual(rows.length, 2);
    assert.strictEqual(rows[0].wei_price, '200000000000000000');
    assert.strictEqual(rows[1].wei_price, null);
  });

  it('Out of five, keep 2 and only one on sale', async () => {
    const artworkId = await artworkSvc.createArtwork({
      name: 'Test purge burn',
      rawdescription: {},
      lat: 49.5086000,
      long: 0.1169000,
      timestamp: new Date('2021-01-01').getTime() / 1000,
      droptimestamp: new Date('2222-02-22').getTime() / 1000,
    });
    const editionId = await editionSvc.createEdition({
      artworkId,
      description: {},
    });
    for (let i = 0; i < 5; i++) {
      // eslint-disable-next-line no-await-in-loop
      const rank = await burnSvc.createBurn(editionId);
      // eslint-disable-next-line no-await-in-loop
      await burnSvc.onSale(editionId, rank, 200000000000000000, null);
    }
    await purgeBurnSvc.purgeUnsold(editionId, 1);
    const [rows] = await sql.query(
      'SELECT rank, wei_price FROM burn WHERE edition_id=? ORDER BY rank',
      [editionId],
    );
    assert.strictEqual(rows.length, 2);
    assert.strictEqual(rows[0].wei_price, '200000000000000000');
    assert.strictEqual(rows[1].wei_price, null);
  });

  it('Lock everything', async () => {
    const artworkId = await artworkSvc.createArtwork({
      name: 'Test purge burn',
      rawdescription: {},
      lat: 49.5086000,
      long: 0.1169000,
      timestamp: new Date('2021-01-01').getTime() / 1000,
      droptimestamp: new Date('2222-02-22').getTime() / 1000,
    });
    const editionId = await editionSvc.createEdition({
      artworkId,
      description: {},
    });
    for (let i = 0; i < 5; i++) {
      // eslint-disable-next-line no-await-in-loop
      const rank = await burnSvc.createBurn(editionId);
      // eslint-disable-next-line no-await-in-loop
      await burnSvc.onSale(editionId, rank, 200000000000000000, null);
    }
    await purgeBurnSvc.purgeUnsold(editionId, 0, purgeBurnSvc.MODE.STOP_SALE);
    const [rows] = await sql.query(
      'SELECT rank, wei_price FROM burn WHERE edition_id=? ORDER BY rank',
      [editionId],
    );
    assert.strictEqual(rows.length, 5);
    rows.forEach((row) => {
      assert.strictEqual(row.wei_price, null);
    });
  });

  it('Sold stuff does not change even if on sale', async () => {
    const artworkId = await artworkSvc.createArtwork({
      name: 'Test purge burn',
      rawdescription: {},
      lat: 49.5086000,
      long: 0.1169000,
      timestamp: new Date('2021-01-01').getTime() / 1000,
      droptimestamp: new Date('2222-02-22').getTime() / 1000,
    });
    const editionId = await editionSvc.createEdition({
      artworkId,
      description: {},
    });
    for (let i = 0; i < 5; i++) {
      // eslint-disable-next-line no-await-in-loop
      const rank = await burnSvc.createBurn(editionId);
      // eslint-disable-next-line no-await-in-loop
      await burnSvc.onSale(editionId, rank, 200000000000000000, null);
    }
    const burn3 = Burn.toBurnId(editionId, 3);
    await sql.query(
      `UPDATE burn SET nft_id=${burn3}, contract_id=1, owner_id=1
       WHERE edition_id=? AND rank=3`,
      [editionId],
    );
    await purgeBurnSvc.purgeUnsold(editionId, 0, purgeBurnSvc.MODE.STOP_SALE);
    const [rows] = await sql.query(
      'SELECT rank, wei_price FROM burn WHERE edition_id=? ORDER BY rank',
      [editionId],
    );
    assert.strictEqual(rows.length, 5);
    assert.strictEqual(rows[2].wei_price, '200000000000000000');
    rows.forEach((row) => {
      if (row.rank !== 3) {
        assert.strictEqual(row.wei_price, null);
      }
    });
    // Clean up
    await sql.query(
      'UPDATE burn SET owner_id=NULL WHERE edition_id=? AND rank=3',
      [editionId],
    );
  });
});
