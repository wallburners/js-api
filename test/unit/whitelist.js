import assert from 'assert';

import { Artwork } from '../../models/Artwork.js';
import Edition from '../../models/Edition.js';
import Burn from '../../models/Burn.js';
import WhitelistEdition from '../../models/WhitelistEdition.js';

import data from '../helpers/data.js';

// This is not a real contract address, just something that looks like one.
const contractAddr = Buffer.from(
  '0x69DEF295D1757EFA32862A074F17853AD64FB7C1',
  'hex',
);
const ETHEUR_RATE = 1683.68;

function getArtwork() {
  const artwork = new Artwork({
    artwork_id: 1,
    dns: 'wallburners.art',
    name: 'artwork1',
    latitude: 123456,
    longitude: 345678,
    birth: new Date(),
    like_count: 3,
    artists: '[{"name": "gerard", "works_count": "3", "id": 7}]',
    curators: null,
    tags: null,
    artwork_description: '{"en": "description in english"}',
    stats: null,
    drop_date: new Date('2222-02-02'),
    reveal_date: null,
    prereveal_wei_price: null,
    prereveal_eur_cent_price: null,
    symbol: 'ETH',
  }, ETHEUR_RATE);
  const edition1 = new Edition({
    edition_id: 1,
    dns: 'wallburners.art',
    total: 2,
    left: 1,
    edition_description: '{"en": "tech details in english"}',
  });
  const edition2 = new Edition({
    edition_id: 2,
    dns: 'wallburners.art',
    total: 2,
    left: 1,
    edition_description: '{"en": "tech details in english"}',
  });
  artwork.editions = [edition1, edition2];
  return artwork;
}

describe('Whitelist', () => {
  it('Whitelist application', () => {
    const artwork = getArtwork();
    const burn1 = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      wei_price: '200000000000000',
      eur_cent_price: null,
      rank: 1,
      collector: null,
      drop_date: new Date('2222-02-02'),
    }, ETHEUR_RATE);
    const burn2 = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      wei_price: '10000000000000',
      eur_cent_price: null,
      rank: 1,
      collector: null,
      drop_date: new Date('2222-02-02'),
    }, ETHEUR_RATE);
    artwork.editions[0].burns = [burn1];
    artwork.editions[1].burns = [burn2];
    const wl = new WhitelistEdition({
      whitelist_id: 1,
      edition_id: 1,
      wei_price: '5000000000000',
      eur_cent_price: null,
    }, ETHEUR_RATE);
    artwork.applyWhitelist([wl]);
    artwork.setPriceTags();
    assert.strictEqual(artwork.pricetag, '0.000005 - 0.00001 ETH');
    assert.match(artwork.pricetageuro, /0\.01 - 0\.[0-9]{2} €/);
    assert.strictEqual(artwork.editions[0].burns[0].status, 'for-sale');
    assert.strictEqual(artwork.editions[0].burns[0].whitelisted, true);
    assert.strictEqual(artwork.editions[1].burns[0].status, 'not-for-sale-yet');
    assert.strictEqual(artwork.editions[1].burns[0].whitelisted, false);
    assert.strictEqual(artwork.droptimestamp, undefined);
  });

  it('Whitelist with EUR price', () => {
    const artwork = getArtwork();
    const burn1 = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      wei_price: '200000000000000',
      eur_cent_price: null,
      rank: 1,
      collector: null,
      drop_date: new Date('2222-02-02'),
    }, ETHEUR_RATE);
    const burn2 = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      wei_price: '10000000000000',
      eur_cent_price: null,
      rank: 1,
      collector: null,
      drop_date: new Date('2222-02-02'),
    }, ETHEUR_RATE);
    artwork.editions[0].burns = [burn1];
    artwork.editions[1].burns = [burn2];
    const wl = new WhitelistEdition({
      whitelist_id: 1,
      edition_id: 1,
      wei_price: null,
      eur_cent_price: '1',
    }, ETHEUR_RATE);
    artwork.applyWhitelist([wl]);
    artwork.setPriceTags();
    assert.strictEqual(artwork.pricetag, '0.000005939370901834 - 0.00001 ETH');
    assert.strictEqual(artwork.pricetageuro, '0.01 - 0.02 €');
    assert.strictEqual(artwork.editions[0].burns[0].status, 'for-sale');
    assert.strictEqual(artwork.editions[0].burns[0].whitelisted, true);
    assert.strictEqual(artwork.editions[1].burns[0].status, 'not-for-sale-yet');
    assert.strictEqual(artwork.editions[1].burns[0].whitelisted, false);
    assert.strictEqual(artwork.droptimestamp, undefined);
  });

  it('Whitelist does not apply to 2nd sale', () => {
    const artwork = getArtwork();
    const burn1 = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      wei_price: '200000000000000',
      eur_cent_price: null,
      rank: 1,
      collector: '[{"id":1, "name":"collector"}]',
      drop_date: new Date('2222-02-02'),
    }, ETHEUR_RATE);
    artwork.editions[0].burns = [burn1];
    artwork.editions[1].burns = [];
    const wl = new WhitelistEdition({
      whitelist_id: 1,
      edition_id: 1,
      wei_price: '5000000000000',
      eur_cent_price: null,
    }, ETHEUR_RATE);
    artwork.applyWhitelist([wl]);
    artwork.setPriceTags();
    assert.strictEqual(artwork.pricetag, '0.0002 ETH');
    assert.match(artwork.pricetageuro, /0\.[0-9]{2} €/);
    assert.strictEqual(artwork.editions[0].burns[0].status, 'for-sale');
    assert.strictEqual(artwork.droptimestamp, undefined);
  });

  it('Whitelist applies even if not on sale with drop date', () => {
    const artwork = getArtwork();
    const burn1 = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      rank: 1,
      wei_price: null,
      eur_cent_price: null,
      drop_date: new Date('2222-02-02'),
    }, ETHEUR_RATE);
    artwork.editions[0].burns = [burn1];
    artwork.editions[1].burns = [];
    const wl = new WhitelistEdition({
      whitelist_id: 1,
      edition_id: 1,
      wei_price: '5000000000000',
      eur_cent_price: null,
    }, ETHEUR_RATE);
    artwork.applyWhitelist([wl]);
    artwork.setPriceTags();
    assert.strictEqual(artwork.pricetag, '0.000005 ETH');
    assert.match(artwork.pricetageuro, /0\.[0-9]{2} €/);
    assert.strictEqual(artwork.editions[0].burns[0].status, 'for-sale');
    assert.strictEqual(artwork.droptimestamp, undefined);
  });

  it('Whitelist applies even if not on sale without drop date', () => {
    const artwork = getArtwork();
    const burn1 = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      rank: 1,
      wei_price: null,
      eur_cent_price: null,
    }, ETHEUR_RATE);
    artwork.editions[0].burns = [burn1];
    artwork.editions[0].total = 1;
    artwork.editions[0].left = 0;
    artwork.editions[1].burns = [];
    const wl = new WhitelistEdition({
      whitelist_id: 1,
      edition_id: 1,
      wei_price: '5000000000000',
      eur_cent_price: null,
    }, ETHEUR_RATE);
    artwork.applyWhitelist([wl]);
    artwork.setPriceTags();
    assert.strictEqual(artwork.pricetag, '0.000005 ETH');
    assert.match(artwork.pricetageuro, /0\.[0-9]{2} €/);
    assert.strictEqual(artwork.editions[0].burns[0].status, 'for-sale');
    assert.strictEqual(artwork.editions[0].total, 1);
    assert.strictEqual(artwork.editions[0].left, 1);
    assert.strictEqual(artwork.droptimestamp, undefined);
  });

  it('Whitelist can apply after drop date', () => {
    const artwork = new Artwork({
      artwork_id: 1,
      dns: 'wallburners.art',
      name: 'artwork1',
      latitude: 123456,
      longitude: 345678,
      birth: new Date(),
      like_count: 3,
      artists: '[{"name": "gerard", "works_count": "3", "id": 7}]',
      curators: null,
      tags: null,
      artwork_description: '{"en": "description in english"}',
      stats: null,
      drop_date: new Date('2021-02-02'),
      reveal_date: null,
      prereveal_wei_price: null,
      prereveai_eur_cent_price: null,
      symbol: 'ETH',
    }, ETHEUR_RATE);
    const edition1 = new Edition({
      edition_id: 1,
      dns: 'wallburners.art',
      total: 2,
      left: 1,
      edition_description: '{"en": "tech details in english"}',
    });
    const burn1 = new Burn({
      nft_id: data.banksyBurn,
      contract_addr: contractAddr,
      wei_price: '200000000000000',
      eur_cent_price: null,
      rank: 1,
      drop_date: new Date('2021-02-02'),
    }, ETHEUR_RATE);
    edition1.burns = [burn1];
    artwork.editions = [edition1];
    const wl = new WhitelistEdition({
      whitelist_id: 1,
      edition_id: 1,
      wei_price: '5000000000000',
      eur_cent_price: null,
    }, ETHEUR_RATE);
    artwork.applyWhitelist([wl]);
    artwork.setPriceTags();
    assert.strictEqual(artwork.pricetag, '0.000005 ETH');
    assert.match(artwork.pricetageuro, /0\.[0-9]{2} €/);
    assert.strictEqual(artwork.editions[0].burns[0].status, 'for-sale');
    assert.strictEqual(artwork.droptimestamp, undefined);
  });
});
