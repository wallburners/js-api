import assert from 'assert';

import sql from '../../utils/db.js';

import rowCount from '../helpers/rowCount.js';
import data from '../helpers/data.js';

import editionSvc from '../../services/EditionService.js';

describe('Edition tests', async () => {
  it('Creates an edition.', async () => {
    const countBefore = await rowCount('edition');
    const editionId = await editionSvc.createEdition({
      artworkId: 2,
      description: { fr: 'Edition en français', en: 'English edition' },
    });
    const countAfter = await rowCount('edition');
    assert.strictEqual(countAfter, countBefore + 1);
    const [rows] = await sql.query(
      'SELECT * FROM edition WHERE id=?',
      [editionId],
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].artwork_id, 2);
    const desc = JSON.parse(rows[0].description);
    assert.strictEqual(desc.fr, 'Edition en français');
    assert.strictEqual(desc.en, 'English edition');
    await sql.query('DELETE FROM edition WHERE id=?', [editionId]);
  });

  it('Gets edition info', async () => {
    const artwork = await editionSvc.getEditionInfo(1, null);
    assert.strictEqual(artwork.id, 1);
    assert.match(artwork.img, /^http.*/);
    assert.match(artwork.img, /^.*img\/artwork\/1.webp/);
    assert.strictEqual(artwork.name, 'Girl with Balloon');
    assert.strictEqual(artwork.dns, 'wallburners.art');
    assert.strictEqual(artwork.lat, 51.5086);
    assert.strictEqual(artwork.long, 0.1169);
    assert.strictEqual(artwork.timestamp, 1034208000);
    assert.strictEqual(artwork.pricetag, '0.000002 ETH');
    assert.match(artwork.pricetageuro, /^0\.[0-9]{2} €$/);
    assert.strictEqual(artwork.likeCount, undefined);
    assert.strictEqual(artwork.likecount, 1);
    assert.strictEqual(artwork.userliked, undefined);
    assert.strictEqual(artwork.curators.length, 1);
    assert.strictEqual(artwork.collectors, undefined);
    assert.strictEqual(artwork.artists.length, 1);
    assert.strictEqual(artwork.artists[0].name, 'Banksy');
    assert.strictEqual(artwork.artists[0].tags.length, 2);
    assert.strictEqual(artwork.artists[0].workscount, 1);
    assert.ok(artwork.artists[0].tags.includes('england'));
    assert.ok(artwork.artists[0].tags.includes('anonymous'));
    assert.strictEqual(artwork.tags.length, 2);
    assert.ok(artwork.tags.includes('balloon'));
    assert.ok(artwork.tags.includes('red'));
    assert.match(
      artwork.description.en,
      /.*stencil mural.*depicting.*girl.*heart-shaped.*balloon.*Waterloo.*/,
    );
    assert.strictEqual(artwork.stats.length, 3);
    assert.strictEqual(artwork.stats[2].day, '2020-12-31');
    assert.strictEqual(artwork.stats[2].views, 5);
    assert.strictEqual(artwork.stats[1].day, '2021-01-01');
    assert.strictEqual(artwork.stats[1].views, 3);
    assert.strictEqual(artwork.stats[0].day, '2021-05-24');
    assert.strictEqual(artwork.stats[0].views, 66);
    assert.strictEqual(artwork.editions.length, 1);
    const edition = artwork.editions[0];
    assert.strictEqual(edition.total, 1);
    assert.strictEqual(edition.left, 1);
    assert.strictEqual(edition.pricetag, '0.000002 ETH');
    assert.match(edition.pricetageuro, /^0\.[0-9]{2} €$/);
    assert.strictEqual(edition.id, '1');
    assert.match(edition.img, /^http.*/);
    assert.match(edition.img, /^.*img\/edition\/1.webp/);
    assert.match(
      edition.techdetails.en,
      /.*artist \*\*Banksy\*\* himself.*makingof .*in 2021.*for Wallburners.$/,
    );
    assert.strictEqual(edition.charity.name, 'Samu social');
    assert.strictEqual(edition.charity.percentage, 12);
    assert.strictEqual(edition.burns.length, 1);
    const burn = edition.burns[0];
    assert.strictEqual(burn.id, data.banksyBurn.toLowerCase());
    assert.strictEqual(burn.rank, 1);
    assert.strictEqual(burn.status, 'for-sale');
    assert.strictEqual(burn.pricetag, '0.000002 ETH');
    assert.match(burn.pricetageuro, /^0\.[0-9]{2} €$/);
    assert.strictEqual(burn.price, '2000000000000');
    assert.strictEqual(burn.collector.id, 1);
    assert.strictEqual(burn.collector.name, 'Antoine');
    assert.match(burn.collector.img, /^.*img\/collector\/1.jpg/);
    assert.strictEqual(edition.exclusivepreviews.length, 2);
    const [excl1, excl2] = edition.exclusivepreviews;
    assert.strictEqual(excl1.type, 'image');
    assert.match(excl1.thumburl, /^.*img\/edition\/1-balloon.webp/);
    assert.strictEqual(excl2.type, 'video');
    assert.match(excl2.thumburl, /^http.*/);
    assert.match(excl2.thumburl, /^.*img\/edition\/1-shred-balloon.webp/);
    assert.match(excl2.trailerurl, /^http.*/);
    assert.match(
      excl2.trailerurl,
      /^.*img\/edition\/1-shred-balloon-trailer.mp4/,
    );
  });

  it('Gets edition info liked by user', async () => {
    const artwork = await editionSvc.getEditionInfo(1, data.founderId);
    assert.strictEqual(artwork.userliked, true);
  });

  it('Gets edition info not liked by user', async () => {
    const artwork = await editionSvc.getEditionInfo(1, 2);
    assert.strictEqual(artwork.userliked, false);
  });

  it('Gets edition info before drop date', async () => {
    const artwork = await editionSvc.getEditionInfo(
      5,
      data.founderId,
      data.founderAccount,
    );
    assert.strictEqual(artwork.id, 3);
    assert.strictEqual(artwork.editions.length, 1);
    assert.strictEqual(artwork.editions[0].id, '5');
    assert.strictEqual(artwork.editions[0].burns.length, 0);
    assert.strictEqual(artwork.editions[0].total, 0);
    assert.strictEqual(artwork.editions[0].rarenesscode, undefined);
  });

  it('Gets previews from edition without asset', async () => {
    const editionId = await editionSvc.createEdition({
      artworkId: 2,
      description: { fr: 'Edition sans asset', en: 'assetless edition' },
    });
    const work = await editionSvc.getEditionInfo(editionId);
    assert.strictEqual(work.id, 2);
    assert.strictEqual(work.editions.length, 1);
    assert.strictEqual(work.editions[0].id, editionId);
    assert.strictEqual(work.editions[0].exclusivepreviews.length, 0);
    await sql.query('DELETE FROM edition WHERE id=?', [editionId]);
  });
});
