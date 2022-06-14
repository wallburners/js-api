import assert from 'assert';

import burnSvc from '../../services/BurnService.js';
import sql from '../../utils/db.js';
import web3 from '../../utils/web3.js';

import Burn from '../../models/Burn.js';

import data from '../helpers/data.js';

const wbDNS = 'wallburners.art';

describe('BurnService - sale', () => {
  it('sets owner', async () => {
    await sql.query(`UPDATE burn SET owner_id=NULL
                     WHERE nft_id=${data.banksyBurn}`);
    await burnSvc.setOwner(data.banksyBurn, data.founderAccount, wbDNS);
    const balloonArtwork = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank,
      null,
    );
    assert.strictEqual(balloonArtwork.editions[0].burns[0].collector.id, 1);
  });

  it('sets owner twice', async () => {
    await sql.query(`UPDATE burn SET owner_id=NULL
                     WHERE nft_id=${data.banksyBurn}`);
    await burnSvc.setOwner(data.banksyBurn, data.founderAccount, wbDNS);
    await burnSvc.setOwner(data.banksyBurn, data.founderAccount, wbDNS);
    const balloonArtwork = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank,
      null,
    );
    assert.strictEqual(balloonArtwork.editions[0].burns[0].collector.id, 1);
  });

  it('put on sale twice at same price', async () => {
    await burnSvc.onSale(data.banksyEdition, data.banksyRank, 3000000000000, 1);
    await burnSvc.onSale(data.banksyEdition, data.banksyRank, 3000000000000, 1);
    const balloonArtwork = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank,
      null,
    );
    const burnBalloon = balloonArtwork.editions[0].burns[0];
    assert.strictEqual(burnBalloon.status, 'for-sale');
    assert.strictEqual(burnBalloon.price, '3000000000000');
    await burnSvc.stopSale(data.banksyEdition, data.banksyRank, 1);
    // Put it back to original value
    await burnSvc.onSale(data.banksyEdition, data.banksyRank, 2000000000000, 1);
  });

  it('put on sale and stops', async () => {
    await burnSvc.onSale(data.banksyEdition, data.banksyRank, 3000000000000, 1);
    let balloonArtwork = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank,
      null,
    );
    let burnBalloon = balloonArtwork.editions[0].burns[0];
    assert.strictEqual(burnBalloon.status, 'for-sale');
    assert.strictEqual(burnBalloon.price, '3000000000000');
    await burnSvc.stopSale(data.banksyEdition, data.banksyRank, 1);
    balloonArtwork = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank,
      null,
    );
    [burnBalloon] = balloonArtwork.editions[0].burns;
    assert.strictEqual(burnBalloon.status, 'not-for-sale');
    // Put it back to original value
    await burnSvc.onSale(data.banksyEdition, data.banksyRank, 2000000000000, 1);
  });
});

describe('BurnService - create', () => {
  it('creates entry in mint', async () => {
    const rnd = Math.floor(Math.random() * 1000);
    const randomMintId = Burn.toBurnId(1e3, rnd);
    await burnSvc.createOrUpdateBurn(randomMintId, 2, rnd);
    const artwork = await burnSvc.getBurnInfo(2, rnd, null);
    assert.strictEqual(artwork.editions[0].burns[0].id, randomMintId);
    await sql.query(`DELETE FROM burn WHERE nft_id=${randomMintId}`);
  });
});

describe('Put on sale with pending', () => {
  it('Cannot put burn on sale if pending owner', async () => {
    const editionId = 2;
    const { address } = await web3.eth.accounts.create();
    const rank = await burnSvc.createBurn(editionId);
    const burnId = Burn.toBurnId(editionId, rank);
    await burnSvc.setOwner(burnId, address, 'wallburners.art');
    try {
      await burnSvc.onSale(editionId, rank, 200000000000000000, null);
      assert.fail('Should not set price if pending owner');
    } catch (e) {
      if (!(e instanceof burnSvc.NotOwnerError)) {
        throw e;
      }
    }
  });
});
