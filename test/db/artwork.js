import assert from 'assert';

import data from '../helpers/data.js';

import artworkSvc from '../../services/ArtworkService.js';

describe('getArtworkInfo', () => {
  it('gets info about girl w balloon', async () => {
    const artwork = await artworkSvc.getArtworkById(data.banksyWork, null);
    assert.strictEqual(artwork.id, data.banksyWork);
    assert.match(artwork.img, /^http.*/);
    assert.match(artwork.img, /^.*img\/artwork\/1.jpg/);
    assert.strictEqual(artwork.name, 'Girl with Balloon');
    assert.strictEqual(artwork.dns, 'wallburners.art');
    assert.strictEqual(artwork.lat, 51.5086);
    assert.strictEqual(artwork.long, 0.1169);
    assert.strictEqual(artwork.timestamp, 1034208000);
    assert.strictEqual(artwork.pricetag, '0.000002 ETH');
    assert.strictEqual(artwork.userliked, undefined);
    assert.strictEqual(artwork.likeCount, undefined);
    assert.strictEqual(artwork.likecount, 1);
    assert.strictEqual(artwork.curators.length, 1);
    assert.strictEqual(artwork.collectors, undefined);
    assert.strictEqual(artwork.artists.length, 1);
    assert.strictEqual(artwork.artists[0].name, 'Banksy');
    assert.match(artwork.artists[0].img, /^.*img\/artist\/1.jpg/);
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
    assert.strictEqual(edition.id, '1');
    assert.match(edition.img, /^http.*/);
    assert.match(edition.img, /^.*img\/edition\/1.jpg/);
    assert.match(
      edition.techdetails.en,
      /.*artist \*\*Banksy\*\* himself.*makingof was produced in 2021/,
    );
    assert.strictEqual(edition.charity.name, 'Samu social');
    assert.strictEqual(edition.charity.percentage, 12);
    const burn = edition.burns[0];
    assert.strictEqual(burn.id, data.banksyBurn.toLowerCase());
    assert.strictEqual(burn.rank, 1);
    assert.strictEqual(burn.status, 'for-sale');
    assert.strictEqual(burn.pricetag, '0.000002 ETH');
    assert.strictEqual(burn.price, '2000000000000');
  });

  it('artwork liked by user', async () => {
    let artwork = await artworkSvc.getArtworkById(data.banksyWork, 1);
    assert.strictEqual(artwork.userliked, true);
    let artworkArray = await artworkSvc.getArtworkShortByCollector(1, 1);
    [artwork] = artworkArray.filter((w) => w.id === 1);
    assert.strictEqual(artwork.userliked, true);
    artworkArray = await artworkSvc.getArtworkShortByCurator(1, 1);
    [artwork] = artworkArray.filter((w) => w.id === 1);
    assert.strictEqual(artwork.userliked, true);
    artworkArray = await artworkSvc.getArtworkShortByTag('red', 1);
    [artwork] = artworkArray.filter((w) => w.id === 1);
    assert.strictEqual(artwork.userliked, true);
    artworkArray = await artworkSvc.getArtworkShortByArtist(1, 1);
    [artwork] = artworkArray.filter((w) => w.id === 1);
    assert.strictEqual(artwork.userliked, true);
  });

  it('artwork not liked by user', async () => {
    let artwork = await artworkSvc.getArtworkById(data.banksyWork, 2);
    assert.strictEqual(artwork.userliked, false);
    let artworkArray = await artworkSvc.getArtworkShortByCollector(1, 2);
    [artwork] = artworkArray.filter((w) => w.id === 1);
    assert.strictEqual(artwork.userliked, false);
    artworkArray = await artworkSvc.getArtworkShortByCurator(1, 2);
    [artwork] = artworkArray.filter((w) => w.id === 1);
    assert.strictEqual(artwork.userliked, false);
    artworkArray = await artworkSvc.getArtworkShortByTag('red', 2);
    [artwork] = artworkArray.filter((w) => w.id === 1);
    assert.strictEqual(artwork.userliked, false);
    artworkArray = await artworkSvc.getArtworkShortByArtist(1, 2);
    [artwork] = artworkArray.filter((w) => w.id === 1);
    assert.strictEqual(artwork.userliked, false);
  });

  it('gets artwork with many editions', async () => {
    const artwork = await artworkSvc.getArtworkById(2, null);
    assert.strictEqual(artwork.id, 2);
    assert.strictEqual(artwork.editions.length, 2);
    assert.strictEqual(artwork.editions[0].id, '2');
    assert.strictEqual(artwork.editions[1].id, '3');
    assert.strictEqual(artwork.editions[1].burns.length, 1);
    assert.strictEqual(artwork.editions[1].burns[0].collector.id, 1);
  });

  it('artwork without burns (pre drop date)', async () => {
    const artwork = await artworkSvc.getArtworkById(3, null);
    assert.strictEqual(artwork.id, 3);
    assert.strictEqual(artwork.editions.length, 1);
    assert.strictEqual(artwork.editions[0].id, '5');
    assert.strictEqual(artwork.editions[0].burns.length, 0);
    assert.strictEqual(artwork.editions[0].total, 0);
    assert.strictEqual(artwork.editions[0].rarenesscode, undefined);
  });

  it('artwork with tags with UTF8', async () => {
    const artwork = await artworkSvc.getArtworkById(2, null);
    assert.strictEqual(artwork.id, 2);
    assert.strictEqual(artwork.tags.length, 2);
    assert.strictEqual(artwork.tags[0], 'égérie');
    assert.strictEqual(artwork.tags[1], 'ladyK');
  });
});

describe('findArtworkByCollector', () => {
  it('gets short info about collector 1', async () => {
    const artworkArray = await artworkSvc.getArtworkShortByCollector(1);
    assert.strictEqual(artworkArray.length, 2);
    let artwork;
    if (artworkArray[0].id === data.banksyWork) {
      [artwork] = artworkArray;
      assert.strictEqual(artworkArray[1].id, 2);
    } else {
      [, artwork] = artworkArray;
      assert.strictEqual(artworkArray[0].id, 2);
    }
    assert.match(artwork.img, /^http.*/);
    assert.match(artwork.img, /^.*img\/artwork\/1-list.jpg/);
    assert.strictEqual(artwork.name, 'Girl with Balloon');
    assert.strictEqual(artwork.lat, 51.5086);
    assert.strictEqual(artwork.long, 0.1169);
    assert.strictEqual(artwork.timestamp, 1034208000);
    assert.strictEqual(artwork.pricetag, '0.000002 ETH');
    assert.strictEqual(artwork.minprice, '2000000000000');
    assert.strictEqual(artwork.maxprice, '2000000000000');
    assert.strictEqual(artwork.userliked, undefined);
    assert.strictEqual(artwork.likeCount, undefined);
    assert.strictEqual(artwork.likecount, 1);
    assert.strictEqual(artwork.total, 1);
    assert.strictEqual(artwork.left, 1);
    assert.strictEqual(artwork.editioncount, 1);
    assert.strictEqual(artwork.curators.length, 1);
    assert.strictEqual(artwork.curators[0].name, 'Pest control');
    assert.strictEqual(artwork.collectors.length, 1);
    assert.strictEqual(artwork.collectors[0].id, 1);
    assert.strictEqual(artwork.artists.length, 1);
    assert.strictEqual(artwork.artists[0].name, 'Banksy');
    assert.strictEqual(artwork.artists[0].tags.length, 2);
    assert.strictEqual(artwork.artists[0].workscount, 1);
    assert.ok(artwork.artists[0].tags.includes('england'));
    assert.ok(artwork.artists[0].tags.includes('anonymous'));
    assert.strictEqual(artwork.tags.length, 2);
    assert.ok(artwork.tags.includes('balloon'));
    assert.ok(artwork.tags.includes('red'));
    assert.strictEqual(artwork.whitelisted, false);
  });
});

describe('findArtworkByCurator', () => {
  it('gets short info about curator 1', async () => {
    const artworkArray = await artworkSvc.getArtworkShortByCurator(1);
    assert.strictEqual(artworkArray.length, 1);
    const [artwork] = artworkArray;
    assert.strictEqual(artwork.id, 1);
    assert.match(artwork.img, /^http.*/);
    assert.match(artwork.img, /^.*img\/artwork\/1-list.jpg/);
    assert.strictEqual(artwork.name, 'Girl with Balloon');
    assert.strictEqual(artwork.lat, 51.5086);
    assert.strictEqual(artwork.long, 0.1169);
    assert.strictEqual(artwork.timestamp, 1034208000);
    assert.strictEqual(artwork.pricetag, '0.000002 ETH');
    assert.strictEqual(artwork.minprice, '2000000000000');
    assert.strictEqual(artwork.maxprice, '2000000000000');
    assert.strictEqual(artwork.userliked, undefined);
    assert.strictEqual(artwork.likeCount, undefined);
    assert.strictEqual(artwork.likecount, 1);
    assert.strictEqual(artwork.total, 1);
    assert.strictEqual(artwork.left, 1);
    assert.strictEqual(artwork.curators.length, 1);
    assert.strictEqual(artwork.collectors.length, 1);
    assert.strictEqual(artwork.collectors[0].id, 1);
    assert.strictEqual(artwork.artists.length, 1);
    assert.strictEqual(artwork.artists[0].name, 'Banksy');
    assert.strictEqual(artwork.artists[0].tags.length, 2);
    assert.strictEqual(artwork.artists[0].workscount, 1);
    assert.ok(artwork.artists[0].tags.includes('england'));
    assert.ok(artwork.artists[0].tags.includes('anonymous'));
    assert.strictEqual(artwork.tags.length, 2);
    assert.ok(artwork.tags.includes('balloon'));
    assert.ok(artwork.tags.includes('red'));
    assert.strictEqual(artwork.whitelisted, false);
  });
});

describe('findArtworkByTag', () => {
  it('gets short info for tag red', async () => {
    const artworkArray = await artworkSvc.getArtworkShortByTag('red');
    assert.strictEqual(artworkArray.length, 1);
    const [artwork] = artworkArray;
    assert.strictEqual(artwork.id, 1);
    assert.match(artwork.img, /^http.*/);
    assert.match(artwork.img, /^.*img\/artwork\/1-list.jpg/);
    assert.strictEqual(artwork.name, 'Girl with Balloon');
    assert.strictEqual(artwork.lat, 51.5086);
    assert.strictEqual(artwork.long, 0.1169);
    assert.strictEqual(artwork.timestamp, 1034208000);
    assert.strictEqual(artwork.pricetag, '0.000002 ETH');
    assert.strictEqual(artwork.minprice, '2000000000000');
    assert.strictEqual(artwork.maxprice, '2000000000000');
    assert.strictEqual(artwork.userliked, undefined);
    assert.strictEqual(artwork.likeCount, undefined);
    assert.strictEqual(artwork.likecount, 1);
    assert.strictEqual(artwork.total, 1);
    assert.strictEqual(artwork.left, 1);
    assert.strictEqual(artwork.curators.length, 1);
    assert.strictEqual(artwork.collectors.length, 1);
    assert.strictEqual(artwork.collectors[0].id, 1);
    assert.strictEqual(artwork.artists.length, 1);
    assert.strictEqual(artwork.artists[0].name, 'Banksy');
    assert.strictEqual(artwork.artists[0].tags.length, 2);
    assert.strictEqual(artwork.artists[0].workscount, 1);
    assert.ok(artwork.artists[0].tags.includes('england'));
    assert.ok(artwork.artists[0].tags.includes('anonymous'));
    assert.strictEqual(artwork.tags.length, 2);
    assert.ok(artwork.tags.includes('balloon'));
    assert.ok(artwork.tags.includes('red'));
    assert.strictEqual(artwork.whitelisted, false);
  });
});

describe('findArtworkByArtist', () => {
  it('gets short info for artist Banksy', async () => {
    const artworkArray = await artworkSvc.getArtworkShortByArtist(1);
    assert.strictEqual(artworkArray.length, 1);
    const [artwork] = artworkArray;
    assert.strictEqual(artwork.id, 1);
    assert.match(artwork.img, /^http.*/);
    assert.match(artwork.img, /^.*img\/artwork\/1-list.jpg/);
    assert.strictEqual(artwork.name, 'Girl with Balloon');
    assert.strictEqual(artwork.lat, 51.5086);
    assert.strictEqual(artwork.long, 0.1169);
    assert.strictEqual(artwork.timestamp, 1034208000);
    assert.strictEqual(artwork.pricetag, '0.000002 ETH');
    assert.strictEqual(artwork.minprice, '2000000000000');
    assert.strictEqual(artwork.maxprice, '2000000000000');
    assert.strictEqual(artwork.userliked, undefined);
    assert.strictEqual(artwork.likeCount, undefined);
    assert.strictEqual(artwork.likecount, 1);
    assert.strictEqual(artwork.total, 1);
    assert.strictEqual(artwork.left, 1);
    assert.strictEqual(artwork.curators.length, 1);
    assert.strictEqual(artwork.collectors.length, 1);
    assert.strictEqual(artwork.collectors[0].id, 1);
    assert.strictEqual(artwork.artists.length, 1);
    assert.strictEqual(artwork.artists[0].name, 'Banksy');
    assert.strictEqual(artwork.artists[0].tags.length, 2);
    assert.strictEqual(artwork.artists[0].workscount, 1);
    assert.ok(artwork.artists[0].tags.includes('england'));
    assert.ok(artwork.artists[0].tags.includes('anonymous'));
    assert.strictEqual(artwork.tags.length, 2);
    assert.ok(artwork.tags.includes('balloon'));
    assert.ok(artwork.tags.includes('red'));
    assert.strictEqual(artwork.whitelisted, false);
  });
});

describe('findArtworkByTerm', () => {
  it('gets short info for Girl with Balloon', async () => {
    const artworkArray = await artworkSvc.getArtworkShortByTerm(
      'girl with balloon',
      ['wallburners.art'],
      10,
      0,
    );
    assert.strictEqual(artworkArray.length, 1);
    const [artwork] = artworkArray;
    assert.strictEqual(artwork.id, 1);
    assert.match(artwork.img, /^http.*/);
    assert.match(artwork.img, /^.*img\/artwork\/1-list.jpg/);
    assert.strictEqual(artwork.name, 'Girl with Balloon');
    assert.strictEqual(artwork.lat, 51.5086);
    assert.strictEqual(artwork.long, 0.1169);
    assert.strictEqual(artwork.timestamp, 1034208000);
    assert.strictEqual(artwork.pricetag, '0.000002 ETH');
    assert.strictEqual(artwork.minprice, '2000000000000');
    assert.strictEqual(artwork.maxprice, '2000000000000');
    assert.strictEqual(artwork.userliked, undefined);
    assert.strictEqual(artwork.likeCount, undefined);
    assert.strictEqual(artwork.likecount, 1);
    assert.strictEqual(artwork.total, 1);
    assert.strictEqual(artwork.left, 1);
    assert.strictEqual(artwork.curators.length, 1);
    assert.strictEqual(artwork.collectors.length, 1);
    assert.strictEqual(artwork.collectors[0].id, 1);
    assert.strictEqual(artwork.artists.length, 1);
    assert.strictEqual(artwork.artists[0].name, 'Banksy');
    assert.strictEqual(artwork.artists[0].tags.length, 2);
    assert.strictEqual(artwork.artists[0].workscount, 1);
    assert.ok(artwork.artists[0].tags.includes('england'));
    assert.ok(artwork.artists[0].tags.includes('anonymous'));
    assert.strictEqual(artwork.tags.length, 2);
    assert.ok(artwork.tags.includes('balloon'));
    assert.ok(artwork.tags.includes('red'));
    assert.strictEqual(artwork.whitelisted, undefined);
  });
});

describe('findArtworkByArtist for editioncount', () => {
  it('gets short info for artist 2', async () => {
    const artworkArray = await artworkSvc.getArtworkShortByArtist(2);
    const [artwork] = artworkArray;
    assert.strictEqual(artwork.id, 2);
    assert.strictEqual(artwork.editioncount, 2);
  });
});
