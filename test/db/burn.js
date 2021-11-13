const assert = require('assert');
const burnSvc = require('../../services/BurnService');
const sql = require('../../utils/db');
const web3 = require('../../utils/web3');

const { banksyBurn, founderAccount } = require('../helpers/data');

describe('BurnService - sale', function() {
  it('sets owner', async function() {
    await burnSvc.setOwner(banksyBurn, founderAccount);
    const balloonArtwork = await burnSvc.getBurnInfo(banksyBurn);
    assert.strictEqual(balloonArtwork.collectors[0].id, 1);
    await sql.query(`UPDATE burn SET owner_id=NULL WHERE nft_id=${banksyBurn}`);
  });

  it('put on sale and stops', async function() {
    await burnSvc.onSale(banksyBurn, 3000000000000);
    let balloonArtwork = await burnSvc.getBurnInfo(banksyBurn);
    let burnBalloon = balloonArtwork.editions[0].burns[0];
    assert.strictEqual(burnBalloon.status, 'for-sale');
    assert.strictEqual(burnBalloon.price, '3000000000000');
    await burnSvc.stopSale(banksyBurn);
    balloonArtwork = await burnSvc.getBurnInfo(banksyBurn);
    burnBalloon = balloonArtwork.editions[0].burns[0];
    assert.strictEqual(burnBalloon.status, 'not-for-sale');
    // Put is back to original value
    await burnSvc.onSale(banksyBurn, 2000000000000);
  });
});

describe('BurnService - create', function() {
  it('creates entry in mint', async function() {
    const rnd = 1e9 + Math.floor(Math.random() * 1000);
    const randomMintId = web3.utils.padLeft(web3.utils.numberToHex(rnd), 64);
    await burnSvc.createBurn(randomMintId, 2, 1001);
    const artwork = await burnSvc.getBurnInfo(randomMintId);
    assert.strictEqual(artwork.editions[0].burns[0].id, randomMintId);
    await sql.query(`DELETE FROM burn WHERE nft_id=${randomMintId}`);
  });
});
