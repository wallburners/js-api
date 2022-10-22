import assert from 'assert';
import crypto from 'crypto';

import sql from '../../utils/db.js';

import Burn from '../../models/Burn.js';

import burnSvc from '../../services/BurnService.js';
import artworkSvc from '../../services/ArtworkService.js';
import artistSvc from '../../services/ArtistService.js';
import editionSvc from '../../services/EditionService.js';
import contractSvc from '../../services/ContractService.js';
import tagSvc from '../../services/TagService.js';
import revealSvc from '../../services/RevealService.js';

import data from '../helpers/data.js';
import createBurnToReveal from '../helpers/createBurnToReveal.js';
import createCryptoSingeBurn from '../helpers/createCryptoSingeBurn.js';

const wbCId = 1;
const wbContract = await contractSvc.getContractById(wbCId);
const cryptoSingeCId = 3;
const account = `0x${crypto.randomBytes(20).toString('hex')}`;

describe('BurnService - create', () => {
  it('create erc721 pending burn', async () => {
    const nftId = await createCryptoSingeBurn(account);
    const [pbRows] = await sql.query(
      `SELECT * FROM pending_burn WHERE nft_id=${nftId} AND contract_id=?`,
      [cryptoSingeCId],
    );
    assert.strictEqual(pbRows.length, 1);
    assert.strictEqual(pbRows[0].show_owner, 1);
    assert.strictEqual(pbRows[0].artwork_id, null);
    assert.strictEqual(pbRows[0].owner_id, null);
    assert.strictEqual(
      `0x${pbRows[0].owner_eth_addr.toString('hex')}`,
      account.toLowerCase(),
    );
    assert.strictEqual(pbRows[0].contract_id, cryptoSingeCId);
    const [bRows] = await sql.query(
      `SELECT * FROM burn WHERE nft_id=${nftId} AND contract_id=?`,
      [cryptoSingeCId],
    );
    assert.strictEqual(bRows.length, 0);
  });

  it('create unrevealed burn, set its owner and reveal it', async () => {
    const {
      workId,
      editionId,
      ranks: [rank1, rank2],
      nftIds: [nft1, nft2],
    } = await createBurnToReveal(2);
    let [pbRows] = await sql.query(
      `SELECT * FROM pending_burn WHERE artwork_id=? AND contract_id=?
       ORDER BY nft_id`,
      [workId, wbCId],
    );
    assert.strictEqual(pbRows.length, 2);
    assert.strictEqual(pbRows[0].show_owner, 1);
    assert.strictEqual(pbRows[0].artwork_id, workId);
    assert.strictEqual(pbRows[0].owner_id, null);
    assert.strictEqual(pbRows[0].owner_eth_addr, null);
    assert.strictEqual(pbRows[0].contract_id, wbCId);
    assert.strictEqual(`0x${pbRows[0].nft_id.toString('hex')}`, nft1);
    assert.strictEqual(pbRows[0].artwork_rank, 1);
    assert.strictEqual(pbRows[1].artwork_rank, 2);
    let [bRows] = await sql.query(
      `SELECT * FROM burn WHERE nft_id=${nft1} AND contract_id=?`,
      [wbCId],
    );
    assert.strictEqual(bRows.length, 0);
    await burnSvc.setETHOwner(wbCId, nft1, account);
    await revealSvc.testingExport.revealBurn(wbCId, nft1, editionId, rank1);
    [pbRows] = await sql.query(
      `SELECT * FROM pending_burn WHERE nft_id=${nft1} AND contract_id=?`,
      [wbCId],
    );
    assert.strictEqual(pbRows.length, 0);
    [bRows] = await sql.query(
      `SELECT * FROM burn WHERE nft_id=${nft1} AND contract_id=?`,
      [wbCId],
    );
    assert.strictEqual(bRows.length, 1);
    assert.strictEqual(bRows[0].show_owner, 1);
    assert.strictEqual(bRows[0].owner_id, null);
    assert.strictEqual(bRows[0].edition_id.toString(), editionId);
    assert.strictEqual(bRows[0].rank, rank1);
    await revealSvc.testingExport.revealBurn(wbCId, nft2, editionId, rank2);
    //  If we create a new pending burn its ID is nft2 because nft1
    // was used (actually owned before reveal) but not nft2, so it
    // is recycled.
    const nft3 = await burnSvc.createUnrevealedBurn(wbCId, workId);
    assert.strictEqual(nft3, nft2);
  });

  it('create unrevealed burn and reveal it', async () => {
    const {
      workId,
      editionId,
      ranks: [rank1, rank2],
      nftIds: [nft1, nft2],
    } = await createBurnToReveal(2);
    let [pbRows] = await sql.query(
      `SELECT * FROM pending_burn WHERE artwork_id=? AND contract_id=?
       ORDER BY nft_id`,
      [workId, wbCId],
    );
    assert.strictEqual(pbRows.length, 2);
    assert.strictEqual(pbRows[0].show_owner, 1);
    assert.strictEqual(pbRows[0].artwork_id, workId);
    assert.strictEqual(pbRows[0].owner_id, null);
    assert.strictEqual(pbRows[0].owner_eth_addr, null);
    assert.strictEqual(pbRows[0].contract_id, wbCId);
    assert.strictEqual(`0x${pbRows[0].nft_id.toString('hex')}`, nft1);
    assert.strictEqual(pbRows[0].artwork_rank, 1);
    assert.strictEqual(pbRows[1].artwork_rank, 2);
    let [bRows] = await sql.query(
      `SELECT * FROM burn WHERE nft_id=${nft1} AND contract_id=?`,
      [wbCId],
    );
    assert.strictEqual(bRows.length, 0);
    await revealSvc.testingExport.revealBurn(wbCId, nft1, editionId, rank1);
    [pbRows] = await sql.query(
      `SELECT * FROM pending_burn WHERE nft_id=${nft1} AND contract_id=?`,
      [wbCId],
    );
    assert.strictEqual(pbRows.length, 0);
    [bRows] = await sql.query(
      'SELECT * FROM burn WHERE edition_id=? AND rank=?',
      [editionId, rank1],
    );
    assert.strictEqual(bRows.length, 1);
    assert.strictEqual(bRows[0].show_owner, 1);
    assert.strictEqual(bRows[0].owner_id, null);
    assert.strictEqual(bRows[0].nft_id, null);
    assert.strictEqual(bRows[0].edition_id.toString(), editionId);
    assert.strictEqual(bRows[0].rank, rank1);
    await revealSvc.testingExport.revealBurn(wbCId, nft2, editionId, rank2);
    // If we create a new pending burn its ID is the same as nft1
    const nft3 = await burnSvc.createUnrevealedBurn(wbCId, workId);
    assert.strictEqual(nft3, nft1);
  });

  it('reveal burn owned by non-collector', async () => {
    const {
      editionId,
      ranks: [rank],
      nftIds: [nftId],
    } = await createBurnToReveal();
    await sql.query(
      `UPDATE pending_burn SET owner_eth_addr=${account}, show_owner=0
       WHERE nft_id=${nftId} AND contract_id=?`,
      [wbCId],
    );
    await revealSvc.testingExport.revealBurn(wbCId, nftId, editionId, rank);
    const [pbRows] = await sql.query(
      `SELECT * FROM pending_burn WHERE nft_id=${nftId} AND contract_id=?`,
      [wbCId],
    );
    assert.strictEqual(pbRows.length, 0);
    const [poRows] = await sql.query(
      'SELECT * FROM pending_owner WHERE edition_id=? AND rank=?',
      [editionId, rank],
    );
    assert.strictEqual(poRows.length, 1);
    const [bRows] = await sql.query(
      `SELECT * FROM burn WHERE nft_id=${nftId} AND contract_id=?`,
      [wbCId],
    );
    assert.strictEqual(bRows.length, 1);
    assert.strictEqual(bRows[0].show_owner, 0);
    assert.strictEqual(bRows[0].owner_id, null);
    assert.strictEqual(bRows[0].edition_id.toString(), editionId);
    assert.strictEqual(bRows[0].rank, rank);
  });

  it('reveal burn owned by collector', async () => {
    const {
      editionId,
      ranks: [rank],
      nftIds: [nftId],
    } = await createBurnToReveal();
    await sql.query(
      `UPDATE pending_burn
       SET owner_eth_addr=${data.founderAccount}, owner_id=${data.founderId}
       WHERE nft_id=${nftId} AND contract_id=?`,
      [wbCId],
    );
    await revealSvc.testingExport.revealBurn(wbCId, nftId, editionId, rank);
    const [pbRows] = await sql.query(
      `SELECT * FROM pending_burn WHERE nft_id=${nftId} AND contract_id=?`,
      [wbCId],
    );
    assert.strictEqual(pbRows.length, 0);
    const [bRows] = await sql.query(
      `SELECT * FROM burn WHERE nft_id=${nftId} AND contract_id=?`,
      [wbCId],
    );
    assert.strictEqual(bRows.length, 1);
    assert.strictEqual(bRows[0].show_owner, 1);
    assert.strictEqual(bRows[0].owner_id, data.founderId);
    assert.strictEqual(bRows[0].edition_id.toString(), editionId);
    assert.strictEqual(bRows[0].rank, rank);
    // Clean-up
    await sql.query(
      `UPDATE burn SET owner_id=null WHERE nft_id=${nftId} AND contract_id=?`,
      [wbCId],
    );
  });

  it('reveal burn on wrong edition/rank', async () => {
    const {
      ranks: [rank],
      nftIds: [nftId],
    } = await createBurnToReveal();
    try {
      await revealSvc.testingExport.revealBurn(wbCId, nftId, 1, rank);
      assert.fail('Reveal on the right edition');
    } catch (err) {
      if (!(err instanceof revealSvc.BadWorkError)) {
        throw err;
      }
    }
  });

  it('Cannot reveal to a minted burn', async () => {
    const {
      editionId,
      ranks: [rank],
      nftIds: [nftId],
    } = await createBurnToReveal();
    await sql.query(
      `UPDATE burn SET contract_id=?, nft_id=${Burn.toBurnId(editionId, rank)}
       WHERE edition_id=? AND rank=?`,
      [wbCId, editionId, rank],
    );
    try {
      await revealSvc.testingExport.revealBurn(wbCId, nftId, editionId, rank);
      assert.fail('Reveal on minted burn');
    } catch (err) {
      if (!(err instanceof revealSvc.BurnAlreadyRevealedError)) {
        throw err;
      }
    }
  });
});

describe('Unrevealed burns availability', () => {
  it('artwork info, sales and reveal', async () => {
    const {
      workId,
      editionId,
      ranks: [rank1, rank2],
      nftIds: [nft1, nft2],
    } = await createBurnToReveal(2);
    let work = await artworkSvc.getArtworkById(workId, null);
    assert.strictEqual(work.total, 2);
    assert.strictEqual(work.left, 2);
    assert.ok(work.revealtimestamp > (new Date('2000-01-01')).getTime() / 1000);
    let [edition] = work.editions;
    assert.strictEqual(edition.total, 2);
    assert.strictEqual(edition.left, undefined);
    await burnSvc.createBurnOnMint(wbCId, nft1, account);
    work = await artworkSvc.getArtworkById(workId, null);
    assert.strictEqual(work.total, 2);
    assert.strictEqual(work.left, 1);
    [edition] = work.editions;
    assert.strictEqual(edition.id, editionId);
    assert.strictEqual(edition.total, 2);
    assert.strictEqual(edition.left, undefined);
    await burnSvc.createBurnOnMint(wbCId, nft2, account);
    work = await artworkSvc.getArtworkById(workId, null);
    assert.strictEqual(work.total, 2);
    assert.strictEqual(work.left, 0);
    await revealSvc.testingExport.revealBurn(wbCId, nft1, editionId, rank1);
    work = await artworkSvc.getArtworkById(workId, null);
    assert.strictEqual(work.total, 2);
    assert.strictEqual(work.left, 0);
    await revealSvc.testingExport.revealBurn(wbCId, nft2, editionId, rank2);
    work = await artworkSvc.getArtworkById(workId, null);
    assert.strictEqual(work.total, 2);
    assert.strictEqual(work.left, 0);
  });

  it('One sale, get Artwork, Edition, Burn', async () => {
    const {
      workId,
      editionId,
      ranks: [rank1],
      nftIds: [nft1],
    } = await createBurnToReveal(2);
    let work = await artworkSvc.getArtworkById(workId, null);
    assert.strictEqual(work.total, 2);
    assert.strictEqual(work.left, 2);
    assert.ok(work.revealtimestamp > (new Date('2000-01-01')).getTime() / 1000);
    await burnSvc.createBurnOnMint(wbCId, nft1, account);
    work = await artworkSvc.getArtworkById(workId, null);
    assert.strictEqual(work.total, 2);
    assert.strictEqual(work.left, 1);
    let [edition] = work.editions;
    assert.strictEqual(edition.total, 2);
    assert.strictEqual(edition.left, undefined);
    work = await editionSvc.getEditionInfo(editionId, null);
    assert.strictEqual(work.total, 2);
    assert.strictEqual(work.left, 1);
    [edition] = work.editions;
    assert.strictEqual(edition.total, 2);
    assert.strictEqual(edition.left, undefined);
    work = await burnSvc.getBurnInfo(editionId, rank1, null);
    assert.strictEqual(work.total, 2);
    assert.strictEqual(work.left, 1);
    [edition] = work.editions;
    assert.strictEqual(edition.total, 2);
    assert.strictEqual(edition.left, undefined);
  });

  it('One sale, getArtworkShort by artist, tag', async () => {
    const {
      workId,
      nftIds: [nft1],
    } = await createBurnToReveal(2);
    const artist = await artistSvc.createArtist({
      name: `Jo the artist who commited ${workId}`,
      description: { en: 'super artist' },
      dns: wbContract.dns,
    });
    const tag = `w${workId}`;
    await artworkSvc.addArtist(workId, artist.id);
    await tagSvc.addArtworkTag(workId, tag, wbContract.dns);
    let [work] = await artworkSvc.getArtworkShortByArtist(artist.id);
    assert.strictEqual(work.id, workId);
    assert.strictEqual(work.total, 2);
    assert.strictEqual(work.left, 2);
    assert.ok(work.revealtimestamp > (new Date('2000-01-01')).getTime() / 1000);
    [work] = await artworkSvc.getArtworkShortByTag(tag, wbContract.dns);
    assert.strictEqual(work.total, 2);
    assert.strictEqual(work.left, 2);
    await burnSvc.createBurnOnMint(wbCId, nft1, account);
    [work] = await artworkSvc.getArtworkShortByArtist(artist.id);
    assert.strictEqual(work.total, 2);
    assert.strictEqual(work.left, 1);
    [work] = await artworkSvc.getArtworkShortByTag(tag, wbContract.dns);
    assert.strictEqual(work.total, 2);
    assert.strictEqual(work.left, 1);
  });
});
