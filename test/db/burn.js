const assert = require('assert');
const burnSvc = require('../../services/BurnService');
const sql = require('../../utils/db');
const web3 = require('../../utils/web3');

const data = require('../helpers/data');

describe('BurnService - sale', function() {
  it('sets owner', async function() {
    await burnSvc.setOwner(data.banksyBurn, data.founderAccount);
    const balloonArtwork = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank
    );
    assert.strictEqual(balloonArtwork.collectors[0].id, 1);
    await sql.query(`UPDATE burn SET owner_id=NULL
                     WHERE nft_id=${data.banksyBurn}`);
  });

  it('put on sale and stops', async function() {
    //  Must be owner to put on sale and stop sale
    await burnSvc.setOwner(data.banksyBurn, data.founderAccount);
    await burnSvc.onSale(data.banksyEdition, data.banksyRank, 3000000000000, 1);
    let balloonArtwork = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank
    );
    let burnBalloon = balloonArtwork.editions[0].burns[0];
    assert.strictEqual(burnBalloon.status, 'for-sale');
    assert.strictEqual(burnBalloon.price, '3000000000000');
    await burnSvc.stopSale(data.banksyEdition, data.banksyRank, 1);
    balloonArtwork = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank
    );
    burnBalloon = balloonArtwork.editions[0].burns[0];
    assert.strictEqual(burnBalloon.status, 'not-for-sale');
    // Put is back to original value
    await burnSvc.onSale(data.banksyEdition, data.banksyRank, 2000000000000, 1);
    await sql.query(`UPDATE burn SET owner_id=NULL
                     WHERE nft_id=${data.banksyBurn}`);
  });
});

describe('BurnService - create', function() {
  it('creates entry in mint', async function() {
    const rnd = 1e9 + Math.floor(Math.random() * 1000);
    const randomMintId = web3.utils.padLeft(web3.utils.numberToHex(rnd), 64);
    await burnSvc.createOrUpdateBurn(randomMintId, 2, rnd);
    const artwork = await burnSvc.getBurnInfo(2, rnd);
    assert.strictEqual(artwork.editions[0].burns[0].id, randomMintId);
    await sql.query(`DELETE FROM burn WHERE nft_id=${randomMintId}`);
  });
});
