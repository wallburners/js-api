import assert from 'assert';
import crypto from 'crypto';

import burnSvc from '../../services/BurnService.js';
import revealSvc from '../../services/RevealService.js';
import sql from '../../utils/db.js';

import Burn from '../../models/Burn.js';

import createBurn from '../helpers/createBurn.js';
import createBurnToReveal from '../helpers/createBurnToReveal.js';
import ensureWalletCollector from '../helpers/setupAccount.js';
import data from '../helpers/data.js';

const wbCId = 1;

describe('BurnService - sale ETH', () => {
  it('sets owner', async () => {
    await sql.query(
      `UPDATE burn SET owner_id=NULL
       WHERE nft_id=${data.banksyBurn}
       AND contract_id=?`,
      [wbCId],
    );
    await burnSvc.setETHOwner(wbCId, data.banksyBurn, data.founderAccount);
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
    await burnSvc.setETHOwner(wbCId, data.banksyBurn, data.founderAccount);
    await burnSvc.setETHOwner(wbCId, data.banksyBurn, data.founderAccount);
    const balloonArtwork = await burnSvc.getBurnInfo(
      data.banksyEdition,
      data.banksyRank,
      null,
    );
    assert.strictEqual(balloonArtwork.editions[0].burns[0].collector.id, 1);
  });

  it('put on sale twice at same price', async () => {
    await burnSvc.onSale(
      data.banksyEdition,
      data.banksyRank,
      3000000000000,
      null,
      1,
    );
    await burnSvc.onSale(
      data.banksyEdition,
      data.banksyRank,
      3000000000000,
      null,
      1,
    );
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
    await burnSvc.onSale(
      data.banksyEdition,
      data.banksyRank,
      2000000000000,
      null,
      1,
    );
  });

  it('put on sale and stops', async () => {
    await burnSvc.onSale(
      data.banksyEdition,
      data.banksyRank,
      3000000000000,
      null,
      1,
    );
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
    await burnSvc.onSale(
      data.banksyEdition,
      data.banksyRank,
      2000000000000,
      null,
      1,
    );
  });
});

describe('BurnService - create', () => {
  it('creates entry in mint', async () => {
    const rnd = Math.floor(Math.random() * 1000);
    const randomMintId = Burn.toBurnId(1e3, rnd);
    await burnSvc.createOrUpdateBurn(wbCId, randomMintId, 2, rnd);
    const artwork = await burnSvc.getBurnInfo(2, rnd, null);
    assert.strictEqual(artwork.editions[0].burns[0].id, randomMintId);
    await sql.query(
      `DELETE FROM burn WHERE nft_id=${randomMintId} AND contract_id=?`,
      [wbCId],
    );
  });
});

describe('BurnService - get', () => {
  it('get contract from edition and rank', async () => {
    const contractAndNFT = await burnSvc.getContractAndNFT(
      data.banksyEdition,
      data.banksyRank,
    );
    assert.strictEqual(contractAndNFT.contractid, 1);
    assert.strictEqual(contractAndNFT.tokenid, data.banksyBurn);
  });

  it('get contract from non minted edition and rank', async () => {
    const editionId = 2;
    const rank = await burnSvc.createBurn(editionId);
    const contractAndNFT = await burnSvc.getContractAndNFT(editionId, rank);
    assert.strictEqual(contractAndNFT.contractid, undefined);
    assert.strictEqual(contractAndNFT.contractaddress, undefined);
    assert.strictEqual(contractAndNFT.tokenid, undefined);
  });
});

describe('Put on sale with pending', () => {
  it('Cannot put burn on sale if pending owner', async () => {
    const editionId = 2;
    const address = `0x${crypto.randomBytes(20).toString('hex')}`;
    const rank = await burnSvc.createBurn(editionId);
    const burnId = Burn.toBurnId(editionId, rank);
    await burnSvc.createBurnOnMint(wbCId, burnId, address);
    await burnSvc.setETHOwner(wbCId, burnId, address);
    try {
      await burnSvc.onSale(editionId, rank, 200000000000000000, null, null);
      assert.fail('Should not set price if pending owner');
    } catch (e) {
      if (!(e instanceof burnSvc.NotOwnerError)) {
        throw e;
      }
    }
  });
});

const ownerAccount = `0x${crypto.randomBytes(20).toString('hex')}`;
const ownerId = await ensureWalletCollector(ownerAccount);
describe('BurnService - sale EUR', async () => {
  it('sets burn owner', async () => {
    const { editionId } = await createBurn();
    await burnSvc.setBurnFiatOwner(editionId, 1, ownerId);
    const work = await burnSvc.getBurnInfo(editionId, 1, null);
    assert.strictEqual(work.editions[0].burns[0].collector.id, ownerId);
  });

  it('sets burn owner twice', async () => {
    const { editionId } = await createBurn();
    await burnSvc.setBurnFiatOwner(editionId, 1, ownerId);
    await burnSvc.setBurnFiatOwner(editionId, 1, ownerId);
    const work = await burnSvc.getBurnInfo(editionId, 1, null);
    assert.strictEqual(work.editions[0].burns[0].collector.id, ownerId);
  });

  it('put on sale and sell', async () => {
    const { editionId } = await createBurn();
    await burnSvc.onSale(editionId, 1, 3000000000000, null, null);
    await burnSvc.setBurnFiatOwner(editionId, 1, ownerId);
    const work = await burnSvc.getBurnInfo(editionId, 1, null);
    assert.strictEqual(work.editions[0].burns[0].collector.id, ownerId);
    const burn = work.editions[0].burns[0];
    assert.strictEqual(burn.status, 'not-for-sale');
    assert.strictEqual(burn.price, undefined);
  });

  it('sets pending burn owner', async () => {
    const { workId, editionId } = await createBurnToReveal();
    await burnSvc.setUnrevealedBurnFiatOwner(workId, 1, ownerId);
    await revealSvc.revealArtwork(workId);
    const work = await burnSvc.getBurnInfo(editionId, 1, null);
    assert.strictEqual(work.editions[0].burns[0].collector.id, ownerId);
  });
});
