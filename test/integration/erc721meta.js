import assert from 'assert';
import fetch from 'node-fetch';

import web3 from '../../utils/web3.js';

import artworkSvc from '../../services/ArtworkService.js';
import editionSvc from '../../services/EditionService.js';

import createBurnForAccount from '../helpers/createBurnForAccount.js';
import createCryptoSingeBurn from '../helpers/createCryptoSingeBurn.js';
import createBurnToReveal from '../helpers/createBurnToReveal.js';
import ensureWalletCollector from '../helpers/setupAccount.js';

import config from '../../config.js';

import testConf from '../config.js';

const wbCId = 1;
const perrotinCId = 2;
const cryptoSingeCId = 3;

describe('ERC721Meta', () => {
  it('gets info for new Lady K burn', async () => {
    const [, , owner] = await web3.eth.getAccounts();
    const { tokenId } = await createBurnForAccount(owner);
    const uri = await web3.PNFT[wbCId].methods.tokenURI(tokenId).call();
    // FIrst part is a rewrite.
    const end = uri.replace(/^.*meta/, '');
    const response = await fetch(`${testConf.server}/erc721meta${end}`);
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.match(body.name, /LadyK on wall by Lady K. - /);
    assert.match(body.description, /<strong>Fede<\/strong>/);
    assert.match(body.external_url, /http.*edition\/2$/);
    assert.match(body.image, /http.*burn\/2\/[0-9]+.webp$/);
    assert.strictEqual(body.attributes[0].trait_type, 'Artists');
    assert.strictEqual(body.attributes[0].value, 'Lady K.');
  });

  it('gets contract metadata', async () => {
    const uri = await web3.PNFT[wbCId].methods.contractURI().call();
    assert.match(uri, /^http.*wallburners.art\/metacontract/);
    const response = await fetch(`${testConf.server}/metacontract`);
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.match(body.external_link, /https.*wallburners.art/);
    assert.strictEqual(body.seller_fee_basis_points, 250);
    assert.strictEqual(body.fee_recipient, config.eth.secondary_sale_account);
  });
});

describe('Meta for non-WB contract', () => {
  it('gets info for burn on contract 2', async () => {
    const artworkId = await artworkSvc.createArtwork({
      name: 'Artwork for second smart contract',
      rawdescription: { en: 'Work for the other smart contract' },
      timestamp: new Date('2022-01-01').getTime() / 1000,
      contractid: 2,
    });
    const editionId = await editionSvc.createEdition({
      artworkId,
      description: { en: 'any description will do' },
    });
    const [, , , , owner] = await web3.eth.getAccounts();
    await ensureWalletCollector(owner, 'perrotin.com');
    const { tokenId } = await createBurnForAccount(owner, editionId);
    const uri = await web3.PNFT[perrotinCId].methods.tokenURI(tokenId).call();
    // FIrst part is a rewrite.
    const end = uri.replace(/^.*meta/, '');
    const response = await fetch(`${testConf.server}/erc721meta${end}`);
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(
      body.external_url,
      `https://perrotin.com/edition/${editionId}`,
    );
    assert.strictEqual(body.attributes[0].trait_type, 'Artist');
    assert.match(
      body.image,
      /https:\/\/perrotin.com\/img.burn\/[0-9]+\/[0-9]+.webp$/,
    );
  });
});

describe('Meta for pending burns', () => {
  it('No meta for burns not handled by our contracts', async () => {
    const { address } = await web3.eth.accounts.create();
    const nftId = await createCryptoSingeBurn(address);
    const csAddr = web3.PNFT[cryptoSingeCId].options.address;
    const response = await fetch(
      `${testConf.server}/erc721meta/${csAddr}/${nftId}`,
    );
    assert.strictEqual(response.status, 404);
  });

  it('Meta for burns not revealed yet', async () => {
    const { address } = await web3.eth.accounts.create();
    const { workId, nftIds: [nftId] } = await createBurnToReveal(
      undefined,
      undefined,
      address,
    );
    const uri = await web3.PNFT[wbCId].methods.tokenURI(nftId).call();
    // First part is a rewrite.
    const end = uri.replace(/^.*meta/, '');
    const response = await fetch(`${testConf.server}/erc721meta${end}`);
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(
      body.external_url,
      `https://wallburners.art/work/${workId}`,
    );
    assert.strictEqual(
      body.image,
      `https://wallburners.art/img/unrevealed/${workId}/1.webp`,
    );
  });
});
