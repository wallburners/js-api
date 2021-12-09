import assert from 'assert';
import burnSvc from '../../services/BurnService.js';
import data from '../helpers/data.js';

describe('getBurnInfo', () => {
  it('gets info about girl w balloon', async () => {
    const id = data.banksyBurn;
    const burnBalloon = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank,
    );
    assert.strictEqual(burnBalloon.id, 1);
    assert.match(burnBalloon.img, /^http.*/);
    assert.match(burnBalloon.img, /^.*img\/artwork\/1.jpg/);
    assert.strictEqual(burnBalloon.name, 'Girl with Balloon');
    assert.strictEqual(burnBalloon.lat, 51.5086);
    assert.strictEqual(burnBalloon.long, 0.1169);
    assert.strictEqual(burnBalloon.timestamp, 1034208000);
    assert.strictEqual(burnBalloon.pricetag, '0.000002 ETH');
    assert.strictEqual(burnBalloon.likeCount, 1);
    assert.strictEqual(burnBalloon.galleries.length, 0);
    assert.strictEqual(burnBalloon.collectors, undefined);
    assert.strictEqual(burnBalloon.artists.length, 1);
    assert.strictEqual(burnBalloon.artists[0].name, 'Banksy');
    assert.strictEqual(burnBalloon.artists[0].tags.length, 2);
    assert.strictEqual(burnBalloon.artists[0].worksCount, 1);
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
    assert.strictEqual(edition.id, '1');
    assert.match(edition.img, /^http.*/);
    assert.match(edition.img, /^.*img\/edition\/1.jpg/);
    assert.match(
      edition.techdetails.en,
      /.*artist himself.*makingof was produced.*for Wallburners.$/,
    );
    assert.strictEqual(edition.charity.name, 'Samu social');
    assert.strictEqual(edition.charity.percentage, 12);
    const burn = burnBalloon.editions[0].burns[0];
    assert.strictEqual(burn.id, id.toLowerCase());
    assert.strictEqual(burn.rank, 1);
    assert.strictEqual(burn.status, 'for-sale');
    assert.strictEqual(burn.pricetag, '0.000002 ETH');
    assert.strictEqual(burn.price, '2000000000000');
  });

  it('gets info about owned burn', async () => {
    const woa = await burnSvc.getBurnInfo(3, 1);
    const burn = woa.editions[0].burns[0];
    assert.strictEqual(burn.collector.id, 1);
    assert.strictEqual(burn.collector.name, 'Antoine');
  });
});
