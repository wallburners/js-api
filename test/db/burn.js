import assert from 'assert';

import burnSvc from '../../services/BurnService.js';
import sql from '../../utils/db.js';

import Burn from '../../models/Burn.js';

import data from '../helpers/data.js';

describe('BurnService - sale', () => {
  it('sets owner', async () => {
    await burnSvc.setOwner(data.banksyBurn, data.founderAccount);
    const balloonArtwork = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank,
    );
    assert.strictEqual(balloonArtwork.editions[0].burns[0].collector.id, 1);
    await sql.query(`UPDATE burn SET owner_id=NULL
                     WHERE nft_id=${data.banksyBurn}`);
  });

  it('sets owner twice', async () => {
    await burnSvc.setOwner(data.banksyBurn, data.founderAccount);
    await burnSvc.setOwner(data.banksyBurn, data.founderAccount);
    const balloonArtwork = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank,
    );
    assert.strictEqual(balloonArtwork.editions[0].burns[0].collector.id, 1);
    await sql.query(`UPDATE burn SET owner_id=NULL
                     WHERE nft_id=${data.banksyBurn}`);
  });

  it('put on sale twice at same price', async () => {
    //  Must be owner to put on sale and stop sale
    await burnSvc.setOwner(data.banksyBurn, data.founderAccount);
    await burnSvc.onSale(data.banksyEdition, data.banksyRank, 3000000000000, 1);
    await burnSvc.onSale(data.banksyEdition, data.banksyRank, 3000000000000, 1);
    const balloonArtwork = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank,
    );
    const burnBalloon = balloonArtwork.editions[0].burns[0];
    assert.strictEqual(burnBalloon.status, 'for-sale');
    assert.strictEqual(burnBalloon.price, '3000000000000');
    await burnSvc.stopSale(data.banksyEdition, data.banksyRank, 1);
    // Put is back to original value
    await burnSvc.onSale(data.banksyEdition, data.banksyRank, 2000000000000, 1);
    await sql.query(`UPDATE burn SET owner_id=NULL
                     WHERE nft_id=${data.banksyBurn}`);
  });

  it('put on sale and stops', async () => {
    //  Must be owner to put on sale and stop sale
    await burnSvc.setOwner(data.banksyBurn, data.founderAccount);
    await burnSvc.onSale(data.banksyEdition, data.banksyRank, 3000000000000, 1);
    let balloonArtwork = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank,
    );
    let burnBalloon = balloonArtwork.editions[0].burns[0];
    assert.strictEqual(burnBalloon.status, 'for-sale');
    assert.strictEqual(burnBalloon.price, '3000000000000');
    await burnSvc.stopSale(data.banksyEdition, data.banksyRank, 1);
    balloonArtwork = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank,
    );
    [burnBalloon] = balloonArtwork.editions[0].burns;
    assert.strictEqual(burnBalloon.status, 'not-for-sale');
    // Put is back to original value
    await burnSvc.onSale(data.banksyEdition, data.banksyRank, 2000000000000, 1);
    await sql.query(`UPDATE burn SET owner_id=NULL
                     WHERE nft_id=${data.banksyBurn}`);
  });
});

describe('BurnService - create', () => {
  it('creates entry in mint', async () => {
    const rnd = Math.floor(Math.random() * 1000);
    const randomMintId = Burn.toBurnId(1e3, rnd);
    await burnSvc.createOrUpdateBurn(randomMintId, 2, rnd);
    const artwork = await burnSvc.getBurnInfo(2, rnd);
    assert.strictEqual(artwork.editions[0].burns[0].id, randomMintId);
    await sql.query(`DELETE FROM burn WHERE nft_id=${randomMintId}`);
  });
});
