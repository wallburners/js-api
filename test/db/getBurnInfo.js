import assert from 'assert';

import sql from '../../utils/db.js';

import burnSvc from '../../services/BurnService.js';

import data from '../helpers/data.js';

describe('getBurnInfo', () => {
  it('gets info about girl w balloon', async () => {
    const id = data.banksyBurn;
    const burnBalloon = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank,
      null,
    );
    assert.strictEqual(burnBalloon.id, 1);
    assert.match(burnBalloon.img, /^http.*/);
    assert.match(burnBalloon.img, /^.*img\/artwork\/1.webp/);
    assert.strictEqual(burnBalloon.name, 'Girl with Balloon');
    assert.strictEqual(burnBalloon.dns, 'wallburners.art');
    assert.strictEqual(burnBalloon.lat, 51.5086);
    assert.strictEqual(burnBalloon.long, 0.1169);
    assert.strictEqual(burnBalloon.timestamp, 1034208000);
    assert.strictEqual(burnBalloon.pricetag, '0.000002 ETH');
    assert.match(burnBalloon.pricetageuro, /^0\.[0-9]{2} €$/);
    assert.strictEqual(burnBalloon.likeCount, undefined);
    assert.strictEqual(burnBalloon.likecount, 1);
    assert.strictEqual(burnBalloon.userliked, undefined);
    assert.strictEqual(burnBalloon.curators.length, 1);
    assert.strictEqual(burnBalloon.curators[0].name, 'Pest control');
    assert.strictEqual(burnBalloon.collectors, undefined);
    assert.strictEqual(burnBalloon.droptimestamp, undefined);
    assert.strictEqual(burnBalloon.artists.length, 1);
    assert.strictEqual(burnBalloon.artists[0].name, 'Banksy');
    assert.strictEqual(burnBalloon.artists[0].tags.length, 2);
    assert.strictEqual(burnBalloon.artists[0].workscount, 1);
    assert.ok(burnBalloon.artists[0].tags.includes('england'));
    assert.ok(burnBalloon.artists[0].tags.includes('anonymous'));
    assert.strictEqual(burnBalloon.tags.length, 2);
    assert.ok(burnBalloon.tags.includes('balloon'));
    assert.ok(burnBalloon.tags.includes('red'));
    assert.match(
      burnBalloon.description.en,
      /.*stencil mural.*depicting.*girl.*heart-shaped.*balloon.*Waterloo.*/,
    );
    assert.strictEqual(burnBalloon.stats.length, 3);
    assert.strictEqual(burnBalloon.stats[2].day, '2020-12-31');
    assert.strictEqual(burnBalloon.stats[2].views, 5);
    assert.strictEqual(burnBalloon.stats[1].day, '2021-01-01');
    assert.strictEqual(burnBalloon.stats[1].views, 3);
    assert.strictEqual(burnBalloon.stats[0].day, '2021-05-24');
    assert.strictEqual(burnBalloon.stats[0].views, 66);
    assert.strictEqual(burnBalloon.editions.length, 1);
    const edition = burnBalloon.editions[0];
    assert.strictEqual(edition.total, 1);
    assert.strictEqual(edition.left, 1);
    assert.strictEqual(edition.pricetag, '0.000002 ETH');
    assert.match(edition.pricetageuro, /^0\.[0-9]{2} €$/);
    assert.strictEqual(edition.id, '1');
    assert.match(edition.img, /^http.*/);
    assert.match(edition.img, /^.*img\/edition\/1.webp/);
    assert.match(
      edition.techdetails.en,
      /.*artist \*\*Banksy\*\* himself.*makingof .* produced.*Wallburners.$/,
    );
    assert.strictEqual(edition.charity.name, 'Samu social');
    assert.strictEqual(edition.charity.percentage, 12);
    const burn = burnBalloon.editions[0].burns[0];
    assert.strictEqual(burn.id, id.toLowerCase());
    assert.strictEqual(burn.rank, 1);
    assert.strictEqual(burn.status, 'for-sale');
    assert.strictEqual(burn.pricetag, '0.000002 ETH');
    assert.match(burn.pricetageuro, /^0\.[0-9]{2} €$/);
    assert.strictEqual(burn.price, '2000000000000');
  });

  it('no like from user', async () => {
    const burnBalloon = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank,
      2,
    );
    assert.strictEqual(burnBalloon.userliked, false);
  });

  it('like from user', async () => {
    const burnBalloon = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank,
      data.founderId,
    );
    assert.strictEqual(burnBalloon.userliked, true);
  });

  it('drop dates affect status', async () => {
    await sql.query(
      `UPDATE artwork SET drop_date=CURRENT_TIMESTAMP() + INTERVAL 10 SECOND
       WHERE id=1`,
    );
    let burnBalloon = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank,
      null,
    );
    let burn = burnBalloon.editions[0].burns[0];
    assert.strictEqual(burn.status, 'not-for-sale-yet');
    await sql.query(
      `UPDATE artwork SET drop_date=CURRENT_TIMESTAMP() - INTERVAL 10 SECOND
       WHERE id=1`,
    );
    burnBalloon = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank,
      null,
    );
    [burn] = burnBalloon.editions[0].burns;
    assert.strictEqual(burn.status, 'for-sale');
    assert.strictEqual(burnBalloon.droptimestamp, undefined);
    const myBurns = await burnSvc.getMyBurns(data.founderId);
    [burnBalloon] = myBurns.filter((work) => work.id === 1);
    assert.strictEqual(burnBalloon.droptimestamp, undefined);
    await sql.query('UPDATE artwork SET drop_date=NULL WHERE id=1');
  });

  it('gets info about owned burn', async () => {
    const woa = await burnSvc.getBurnInfo(3, 1, null);
    const burn = woa.editions[0].burns[0];
    assert.strictEqual(burn.collector.id, 1);
    assert.strictEqual(burn.collector.name, 'Antoine');
  });
});

describe('getMyBurns', () => {
  it('gets info about burns owned by founder', async () => {
    const myBurns = await burnSvc.getMyBurns(data.founderId);
    const [burnBalloon] = myBurns.filter((work) => work.id === 1);
    assert.strictEqual(burnBalloon.id, 1);
    assert.strictEqual(burnBalloon.name, 'Girl with Balloon');
    assert.strictEqual(burnBalloon.dns, 'wallburners.art');
    assert.strictEqual(burnBalloon.lat, 51.5086);
    assert.strictEqual(burnBalloon.long, 0.1169);
    assert.strictEqual(burnBalloon.timestamp, 1034208000);
    assert.strictEqual(burnBalloon.price, '2000000000000');
    assert.strictEqual(burnBalloon.pricetag, '0.000002 ETH');
    assert.strictEqual(burnBalloon.pricetageuro, undefined);
    assert.strictEqual(burnBalloon.likeCount, undefined);
    assert.strictEqual(burnBalloon.likecount, undefined);
    assert.strictEqual(burnBalloon.userliked, undefined);
    assert.strictEqual(burnBalloon.curators, undefined);
    assert.strictEqual(burnBalloon.collectors, undefined);
    assert.strictEqual(burnBalloon.droptimestamp, undefined);
    assert.strictEqual(burnBalloon.artists.length, 1);
    assert.strictEqual(burnBalloon.artists[0].name, 'Banksy');
    assert.strictEqual(burnBalloon.artists[0].tags.length, 2);
    assert.strictEqual(burnBalloon.artists[0].workscount, 1);
    assert.ok(burnBalloon.artists[0].tags.includes('england'));
    assert.ok(burnBalloon.artists[0].tags.includes('anonymous'));
    assert.strictEqual(burnBalloon.tags, undefined);
    assert.strictEqual(burnBalloon.description, undefined);
    assert.strictEqual(burnBalloon.stats, undefined);
    assert.strictEqual(burnBalloon.editions.length, 1);
    const edition = burnBalloon.editions[0];
    assert.strictEqual(edition.total, undefined);
    assert.strictEqual(edition.left, undefined);
    assert.strictEqual(edition.pricetag, undefined);
    assert.strictEqual(edition.pricetageuro, undefined);
    assert.strictEqual(edition.id, '1');
    assert.match(edition.img, /^http.*/);
    assert.match(edition.img, /^.*img\/edition\/1.webp/);
    assert.strictEqual(edition.techdetails, undefined);
    assert.strictEqual(edition.charity, undefined);
    const burn = burnBalloon.editions[0].burns[0];
    assert.strictEqual(burn.id, data.banksyBurn.toLowerCase());
    assert.strictEqual(burn.rank, 1);
    assert.strictEqual(burn.status, 'for-sale');
    assert.strictEqual(burn.price, '2000000000000');
    assert.strictEqual(burn.pricetag, undefined);
    assert.strictEqual(burn.pricetageuro, undefined);
    assert.strictEqual(burn.putonsaletimestamp, 12355200);
    assert.strictEqual(burn.purchaseprice, '1000000000000');
    assert.strictEqual(burn.devicename, 'Nokia 9110');
    assert.strictEqual(burn.showowner, true);
  });
});
