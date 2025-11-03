import assert from 'assert';

import { Artwork, ArtworkShort, priceTag } from '../../models/Artwork.js';
import Edition from '../../models/Edition.js';
import Burn from '../../models/Burn.js';

import LN from '../../utils/LanguageNegotiator.js';

import data from '../helpers/data.js';

const mockLN = new LN('en', 'wallburners.art');

// This is not a real contract address, just something that looks like one.
const contractAddr = Buffer.from(
  '0x69DEF295D1757EFA32862A074F17853AD64FB7C1',
  'hex',
);
const ETHEUR_RATE = 1687.16;

function getBaseArtwork(rowDataOverride) {
  const artwork = new Artwork({
    artwork_id: 1,
    dns: 'wallburners.art',
    artwork_name: 'artwork1',
    latitude: 123456,
    longitude: 345678,
    birth: new Date('1970-01-02 GMT'),
    like_count: 3,
    artists: '[{"name": "gerard", "works_count": "3", "id": 7, "tags": null}]',
    curators: null,
    tags: null,
    artwork_description: '{"en": "description in english"}',
    stats: null,
    drop_date: null,
    reveal_date: null,
    prereveal_wei_price: null,
    prereveal_eur_cent_price: null,
    prereveal_description: {},
    prereveal_show_base_info: 0,
    symbol: 'ETH',
    ...rowDataOverride,
  }, ETHEUR_RATE);
  const edition = new Edition({
    edition_id: 1,
    dns: 'wallburners.art',
    total: 2,
    left: 1,
    edition_description: '{"en": "tech details in english"}',
  });
  artwork.editions = [edition];
  return artwork;
}

function getShortArtworkRow(rowDataOverride) {
  return {
    artwork_id: 1,
    dns: 'wallburners.art',
    artwork_name: 'artwork1',
    latitude: 123456,
    longitude: 345678,
    birth: new Date(),
    drop_date: null,
    reveal_date: null,
    prereveal_wei_price: null,
    prereveal_eur_cent_price: null,
    prereveal_show_base_info: 0,
    sales_info: `{
      "max_price": "000000000000000000000000000000000100000000000000",
      "min_price": "000000000000000000000000000000000020000000000000",
      "max_eur_cent_price": null,
      "min_eur_cent_price": null,
      "total": "7",
      "left": "3"
    }`,
    like_count: 3,
    in_whitelist: 0,
    artists: '[{"name": "gerard", "works_Count": "3", "id": 7}]',
    curators: null,
    tags: null,
    artwork_description: '{"en": "description in english"}',
    stats: null,
    collectors: null,
    user_liked: 1,
    symbol: 'ETH',
    ...rowDataOverride,
  };
}

describe('Artwork', () => {
  it('price tags on burns', () => {
    const artwork = getBaseArtwork();
    const burn1 = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      wei_price: '200000000000000',
      eur_cent_price: null,
      rank: 1,
      collector: null,
    }, ETHEUR_RATE);
    const burn2 = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      wei_price: '10000000000000',
      eur_cent_price: null,
      rank: 2,
      collector: null,
    }, ETHEUR_RATE);
    artwork.editions[0].burns = [burn1, burn2];
    artwork.setPriceTags();
    assert.strictEqual(artwork.pricetag, '0.00001 - 0.0002 ETH');
    assert.strictEqual(artwork.pricetageuro, '0.02 - 0.34 €');
  });

  it('price tags on burns in ETH/EUR', () => {
    const artwork = getBaseArtwork();
    const burn1 = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      wei_price: null,
      eur_cent_price: '2',
      rank: 1,
      collector: null,
    }, ETHEUR_RATE);
    const burn2 = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      wei_price: '10000000000000',
      eur_cent_price: '99',
      rank: 2,
      collector: null,
    }, ETHEUR_RATE);
    artwork.editions[0].burns = [burn1, burn2];
    artwork.setPriceTags();
    assert.strictEqual(artwork.pricetag, '0.00001 - 0.000011854240261742 ETH');
    assert.strictEqual(artwork.pricetageuro, '0.02 - 0.99 €');
  });

  it('price on unrevealed work', () => {
    const artwork = getBaseArtwork({
      reveal_date: new Date('2222-12-12'),
      prereveal_wei_price: '700000000000000000',
      prereveal_description: '{"fr": "prereveal desc"}',
    });
    const burn1 = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      rank: 1,
      collector: null,
    }, ETHEUR_RATE);
    artwork.editions[0].burns = [burn1];
    artwork.setPriceTags();
    assert.strictEqual(artwork.revealtimestamp, 7982150400);
    assert.strictEqual(artwork.prerevealprice, '700000000000000000');
    assert.strictEqual(artwork.description.fr, 'prereveal desc');
    assert.strictEqual(artwork.pricetag, '0.7 ETH');
    assert.match(artwork.pricetageuro, /^[0-9]{3,4}\.[0-9]{2} €$/);
  });

  it('price in EUR on unrevealed work', () => {
    const artwork = getBaseArtwork({
      reveal_date: new Date('2222-12-12'),
      prereveal_eur_cent_price: '7000',
      prereveal_description: '{"fr": "prereveal desc"}',
    });
    const burn1 = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      rank: 1,
      collector: null,
    }, ETHEUR_RATE);
    artwork.editions[0].burns = [burn1];
    artwork.setPriceTags();
    assert.strictEqual(artwork.revealtimestamp, 7982150400);
    assert.strictEqual(artwork.prerevealeurcentprice, '7000');
    assert.strictEqual(artwork.prerevealprice, '41489840916095688');
    assert.strictEqual(artwork.pricetag, '0.041489840916095688 ETH');
    assert.strictEqual(artwork.pricetageuro, '70 €');
  });

  it('price tags on free burns', () => {
    const artwork = getBaseArtwork();
    const burn1 = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      wei_price: '0',
      eur_cent_price: null,
      rank: 1,
      collector: null,
    }, ETHEUR_RATE);
    const burn2 = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      wei_price: '0',
      eur_cent_price: null,
      rank: 2,
      collector: null,
    }, ETHEUR_RATE);
    artwork.editions[0].burns = [burn1, burn2];
    artwork.setPriceTags();
    assert.strictEqual(artwork.pricetag, '0 ETH');
    assert.strictEqual(artwork.pricetageuro, '0 €');
  });

  it('description, location, img and title on unrevealed work', () => {
    const work = getBaseArtwork({
      reveal_date: new Date('2222-12-12'),
      prereveal_wei_price: '700000000000000000',
      prereveal_description: '{"en": "prereveal desc"}',
    });
    work.setPriceTags();
    assert.strictEqual(work.revealtimestamp, 7982150400);
    assert.strictEqual(work.prerevealprice, '700000000000000000');
    assert.strictEqual(work.description.en, 'prereveal desc');
    assert.strictEqual(work.lat, undefined);
    assert.strictEqual(work.long, undefined);
    assert.strictEqual(work.name, undefined);
    assert.strictEqual(work.timestamp, undefined);
    assert.strictEqual(work.pricetag, '0.7 ETH');
    assert.match(work.pricetageuro, /^[0-9]{3,4}\.[0-9]{2} €$/);
    assert.match(work.img, /img\/unrevealed\/1.webp/);
    assert.match(work.listimg, /img\/unrevealed\/1-list.webp/);
    // present should not exist but if it does, it should not define name.
    assert.ok(typeof work.present !== 'function'
      || work.present(mockLN) || work.name === undefined);
  });

  it('unrevealed work with option to show base info', () => {
    const work = getBaseArtwork({
      reveal_date: new Date('2222-12-12'),
      prereveal_wei_price: '700000000000000000',
      prereveal_description: '{"en": "prereveal desc"}',
      prereveal_show_base_info: 1,
    });
    work.setPriceTags();
    assert.strictEqual(work.revealtimestamp, 7982150400);
    assert.strictEqual(work.prerevealprice, '700000000000000000');
    assert.strictEqual(work.description.en, 'prereveal desc');
    assert.strictEqual(work.lat, 0.0123456);
    assert.strictEqual(work.long, 0.0345678);
    assert.strictEqual(work.name, 'artwork1');
    assert.strictEqual(work.timestamp, 86400);
    assert.strictEqual(work.pricetag, '0.7 ETH');
    assert.match(work.pricetageuro, /^[0-9]{3,4}\.[0-9]{2} €$/);
    assert.match(work.img, /img\/unrevealed\/1.webp/);
    assert.match(work.listimg, /img\/unrevealed\/1-list.webp/);
  });

  it('description, location, img and title on short work unrevealed', () => {
    const work = new ArtworkShort(getShortArtworkRow({
      reveal_date: new Date('2222-12-12'),
      prereveal_wei_price: '700000000000000000',
    }), ETHEUR_RATE);
    assert.strictEqual(work.revealtimestamp, 7982150400);
    assert.strictEqual(work.prerevealprice, '700000000000000000');
    assert.strictEqual(work.description, undefined);
    assert.strictEqual(work.lat, undefined);
    assert.strictEqual(work.long, undefined);
    assert.strictEqual(work.name, undefined);
    assert.strictEqual(work.pricetag, '0.7 ETH');
    assert.match(work.pricetageuro, /^[0-9]{3,4}\.[0-9]{2} €$/);
    assert.match(work.img, /img\/unrevealed\/1-list.webp/);
    work.present(mockLN);
    assert.strictEqual(work.name, '???');
  });

  it('description, location, img and work already revealed', () => {
    const work = getBaseArtwork({
      reveal_date: new Date('2021-12-12'),
      prereveal_wei_price: '700000000000000000',
      prereveal_description: '{"en": "prereveal desc"}',
    });
    assert.strictEqual(work.revealtimestamp, undefined);
    assert.strictEqual(work.description.en, 'description in english');
    assert.strictEqual(work.lat, 0.0123456);
    assert.strictEqual(work.long, 0.0345678);
    assert.strictEqual(work.name, 'artwork1');
    assert.match(work.img, /img\/artwork\/1.webp/);
    assert.match(work.listimg, /img\/artwork\/1-list.webp/);
  });

  it('owner sees his/her burns', () => {
    const artwork = getBaseArtwork();
    const burn = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      wei_price: '10000000000000',
      rank: 2,
      collector: '[{"id": 1, "name": "Mr foo", "showowner": 0}]',
    });
    artwork.editions[0].burns = [burn];
    artwork.hideInvisibleCollectors(1, mockLN);
    assert.strictEqual(burn.collector.name, 'Mr foo');
    assert.strictEqual(burn.collector.showowner, undefined);
  });

  it('non-owner does not see invisible owners', () => {
    const artwork = getBaseArtwork();
    const burn = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      wei_price: '10000000000000',
      rank: 2,
      collector: '[{"id": 1, "name": "Mr foo", "showowner": 0}]',
    });
    artwork.editions[0].burns = [burn];
    artwork.hideInvisibleCollectors(2, mockLN);
    assert.strictEqual(burn.collector.name, 'Anonymous');
    assert.match(burn.collector.img, /http.*img\/collector\/0.jpg/);
  });

  it('public does not see invisible owners', () => {
    const artwork = getBaseArtwork();
    const burn = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      wei_price: '10000000000000',
      rank: 2,
      collector: '[{"id": 1, "name": "Mr foo", "showowner": 0}]',
    });
    artwork.editions[0].burns = [burn];
    artwork.hideInvisibleCollectors(null, mockLN);
    assert.strictEqual(burn.collector.name, 'Anonymous');
    assert.strictEqual(burn.collector.img, 'https://wallburners.art/img/collector/0.jpg');
  });

  it('owner appears in collectors in short artworks', () => {
    const row = getShortArtworkRow();
    row.collectors = '[{"id": 1, "name": "Mr foo", "showowner": 0}]';
    const artwork = new ArtworkShort(row, ETHEUR_RATE);
    artwork.hideInvisibleCollectors(1, mockLN);
    assert.strictEqual(artwork.collectors[0].name, 'Mr foo');
    assert.strictEqual(artwork.collectors[0].showowner, undefined);
    assert.strictEqual(artwork.minprice, '20000000000000');
    assert.strictEqual(artwork.maxprice, '100000000000000');
    assert.strictEqual(artwork.pricetag, '0.00002 - 0.0001 ETH');
    assert.match(artwork.pricetageuro, /0\.03 - 0\.[0-9]{2} €/);
    assert.strictEqual(artwork.left, 3);
    assert.strictEqual(artwork.total, 7);
    assert.strictEqual(artwork.whitelisted, false);
    assert.strictEqual(artwork.userliked, true);
  });

  it('non-owner does not appear in short artworks', () => {
    const row = getShortArtworkRow();
    row.collectors = '[{"id": 1, "name": "Mr foo", "showowner": 0}]';
    const artwork = new ArtworkShort(row, ETHEUR_RATE);
    artwork.hideInvisibleCollectors(2, mockLN);
    assert.strictEqual(artwork.collectors.length, 0);
  });

  it('public does not appear in short artworks', () => {
    const row = getShortArtworkRow();
    row.collectors = '[{"id": 1, "name": "Mr foo", "showowner": 0}]';
    const artwork = new ArtworkShort(row, ETHEUR_RATE);
    artwork.hideInvisibleCollectors(null, mockLN);
    assert.strictEqual(artwork.collectors.length, 0);
  });

  it('rareness', () => {
    const row = {
      edition_id: 1,
      dns: 'wallburners.art',
      total: 2,
      left: 1,
      edition_description: '{"en": "tech details in english"}',
    };
    let edition = new Edition(row);
    assert.strictEqual(edition.rareness, undefined);
    assert.strictEqual(edition.rarenesscode, 'ultrarare');
    row.total = 1;
    edition = new Edition(row);
    assert.strictEqual(edition.rarenesscode, 'unique');
    row.total = 15;
    edition = new Edition(row);
    assert.strictEqual(edition.rarenesscode, 'ultrarare');
    row.total = 16;
    edition = new Edition(row);
    assert.strictEqual(edition.rarenesscode, 'rare');
  });

  it('no artists is a possibility', () => {
    const artwork = new Artwork({
      artwork_id: 1,
      dns: 'wallburners.art',
      name: 'artwork1',
      latitude: 123456,
      longitude: 345678,
      birth: new Date(),
      like_count: 3,
      artists: null,
      curators: null,
      tags: null,
      artwork_description: '{"en": "description in english"}',
      stats: null,
      drop_date: null,
      reveal_date: null,
      prereveal_wei_price: null,
    }, ETHEUR_RATE);
    assert.strictEqual(artwork.artists.length, 0);
  });

  it('no lat/long', () => {
    const artwork = new Artwork({
      artwork_id: 1,
      dns: 'wallburners.art',
      name: 'artwork1',
      latitude: null,
      longitude: null,
      birth: new Date(),
      like_count: 3,
      artists: null,
      curators: null,
      tags: null,
      artwork_description: '{"en": "description in english"}',
      stats: null,
      drop_date: null,
      reveal_date: null,
      prereveal_wei_price: null,
    }, ETHEUR_RATE);
    assert.strictEqual(artwork.lat, undefined);
    assert.strictEqual(artwork.long, undefined);
  });

  it('artist with tags', () => {
    const artwork = new Artwork({
      artwork_id: 1,
      dns: 'wallburners.art',
      name: 'artwork1',
      latitude: 123456,
      longitude: 345678,
      birth: new Date(),
      artists: '[{"name": "gerard", "works_count": "3", "id": 7, "tags": [{"t": "crew156"},{"t": "girlsinstreetart"},{"t": "ladyk"}]}]',
      like_count: 3,
      curators: null,
      tags: null,
      artwork_description: '{"en": "description in english"}',
      stats: null,
      drop_date: null,
      reveal_date: null,
      prereveal_wei_price: null,
    }, ETHEUR_RATE);
    assert.strictEqual(artwork.artists.length, 1);
    assert.strictEqual(artwork.artists[0].tags.length, 3);
  });

  it('short artwork with no burn', () => {
    const row = getShortArtworkRow();
    row.sales_info = `{
      "max_price": null,
      "max_eur_cent_price": null,
      "min_price": null,
      "min_eur_cent_price": null,
      "total": "0",
      "left": null
    }`;
    const artwork = new ArtworkShort(row, ETHEUR_RATE);
    assert.strictEqual(artwork.total, 0);
    assert.strictEqual(artwork.left, 0);
    assert.strictEqual(artwork.minprice, undefined);
    assert.strictEqual(artwork.maxprice, undefined);
  });

  it('short artwork with offered burns', () => {
    const row = getShortArtworkRow();
    row.sales_info = `{
      "max_price": "0",
      "max_eur_cent_price": null,
      "min_price": "0",
      "min_eur_cent_price": null,
      "total": "1",
      "left": "1"
    }`;
    const artwork = new ArtworkShort(row, ETHEUR_RATE);
    assert.strictEqual(artwork.total, 1);
    assert.strictEqual(artwork.left, 1);
    assert.strictEqual(artwork.minprice, '0');
    assert.strictEqual(artwork.maxprice, '0');
    assert.strictEqual(artwork.pricetag, '0 ETH');
  });

  it('short artwork with prices in EUR and ETH', () => {
    const row = getShortArtworkRow();
    row.sales_info = `{
      "max_price": "1000000000000000000",
      "max_eur_cent_price": 20000,
      "min_price": null,
      "min_eur_cent_price": 100,
      "total": "3",
      "left": "3"
    }`;
    const artwork = new ArtworkShort(row, ETHEUR_RATE);
    assert.strictEqual(artwork.maxprice, '1000000000000000000');
    assert.strictEqual(artwork.minprice, '592712013087081');
    assert.strictEqual(artwork.pricetag, '0.000592712013087081 - 1 ETH');
    assert.strictEqual(artwork.pricetageuro, '1 - 200 €');
  });

  it('short artwork with no birth', () => {
    const row = getShortArtworkRow({ birth: null });
    const artwork = new ArtworkShort(row, ETHEUR_RATE);
    assert.strictEqual(artwork.timestamp, undefined);
  });
});

describe('priceTag', () => {
  assert.strictEqual(priceTag('ETH', '7000000000000000'), '0.007 ETH');
  assert.strictEqual(
    priceTag('ETH', '7000000000000000', '6000000000000000'),
    '0.006 - 0.007 ETH',
  );
  assert.strictEqual(
    priceTag('POL', '7000000000000000', 8000000000000000),
    '0.007 - 0.008 POL',
  );
  assert.strictEqual(
    priceTag('ETH', 7000000000000000, '7000000000000000'),
    '0.007 ETH',
  );
  assert.strictEqual(
    priceTag('ETH', '15000000000000000000', '5000000000000000000'),
    '5 - 15 ETH',
  );
  assert.strictEqual(priceTag('ETH', '0'), '0 ETH');
});
