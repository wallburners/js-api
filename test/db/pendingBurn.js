import assert from 'assert';

import sql from '../../utils/db.js';
import web3 from '../../utils/web3.js';

import Burn from '../../models/Burn.js';

import burnSvc from '../../services/BurnService.js';
import artworkSvc from '../../services/ArtworkService.js';
import editionSvc from '../../services/EditionService.js';

import data from '../helpers/data.js';

const wbCId = 1;
const cryptoSingeCId = 3;
const account = (await web3.eth.accounts.create()).address;

async function createWorkEditionBurn() {
  const workId = await artworkSvc.createArtwork({
    name: 'Artwork to be revealed',
    rawdescription: { en: 'Work to be revealed' },
    timestamp: new Date('2022-01-01').getTime() / 1000,
    contractid: wbCId,
    revealtimestamp: new Date('2122-01-01').getTime() / 1000,
  });
  const editionId = await editionSvc.createEdition({
    artworkId: workId,
    description: { en: 'edition to reveal' },
  });
  const rank = await burnSvc.createBurn(editionId);
  return { workId, editionId, rank };
}

describe('BurnService - create', () => {
  it('create erc721 pending burn', async () => {
    let nftId;
    while (nftId === undefined) {
      const rnd = Math.floor(Math.random() * 10000);
      nftId = web3.utils.padLeft(web3.utils.numberToHex(rnd), 64);
      // eslint-disable-next-line no-await-in-loop
      const [rows] = await sql.query(
        `SELECT 'b' FROM burn WHERE nft_id=${nftId} AND contract_id=?
         UNION
         SELECT 'pb' FROM pending_burn WHERE nft_id=${nftId} AND contract_id=?`,
        [cryptoSingeCId, cryptoSingeCId],
      );
      if (rows.length > 0) {
        // Try again.
        nftId = undefined;
      }
    }
    await burnSvc.createBurnOnMint(cryptoSingeCId, nftId, account);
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

  it('create unrevealed burn and reveal it', async () => {
    const { workId, editionId, rank } = await createWorkEditionBurn();
    const nftId = await burnSvc.createUnrevealedBurn(wbCId, workId);
    let [pbRows] = await sql.query(
      `SELECT * FROM pending_burn WHERE nft_id=${nftId} AND contract_id=?`,
      [wbCId],
    );
    assert.strictEqual(pbRows.length, 1);
    assert.strictEqual(pbRows[0].show_owner, 1);
    assert.strictEqual(pbRows[0].artwork_id, workId);
    assert.strictEqual(pbRows[0].owner_id, null);
    assert.strictEqual(pbRows[0].owner_eth_addr, null);
    assert.strictEqual(pbRows[0].contract_id, wbCId);
    let [bRows] = await sql.query(
      `SELECT * FROM burn WHERE nft_id=${nftId} AND contract_id=?`,
      [wbCId],
    );
    assert.strictEqual(bRows.length, 0);
    await burnSvc.revealBurn(wbCId, nftId, editionId, rank);
    [pbRows] = await sql.query(
      `SELECT * FROM pending_burn WHERE nft_id=${nftId} AND contract_id=?`,
      [wbCId],
    );
    assert.strictEqual(pbRows.length, 0);
    [bRows] = await sql.query(
      `SELECT * FROM burn WHERE nft_id=${nftId} AND contract_id=?`,
      [wbCId],
    );
    assert.strictEqual(bRows.length, 1);
    assert.strictEqual(bRows[0].show_owner, 1);
    assert.strictEqual(bRows[0].owner_id, null);
    assert.strictEqual(bRows[0].edition_id.toString(), editionId);
    assert.strictEqual(bRows[0].rank, rank);
  });

  it('reveal burn owned by non-collector', async () => {
    const { workId, editionId, rank } = await createWorkEditionBurn();
    const nftId = await burnSvc.createUnrevealedBurn(wbCId, workId);
    await sql.query(
      `UPDATE pending_burn SET owner_eth_addr=${account}, show_owner=0
       WHERE nft_id=${nftId} AND contract_id=?`,
      [wbCId],
    );
    await burnSvc.revealBurn(wbCId, nftId, editionId, rank);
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
    const { workId, editionId, rank } = await createWorkEditionBurn();
    const nftId = await burnSvc.createUnrevealedBurn(wbCId, workId);
    await sql.query(
      `UPDATE pending_burn
       SET owner_eth_addr=${data.founderAccount}, owner_id=${data.founderId}
       WHERE nft_id=${nftId} AND contract_id=?`,
      [wbCId],
    );
    await burnSvc.revealBurn(wbCId, nftId, editionId, rank);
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
    const { workId, rank } = await createWorkEditionBurn();
    const nftId = await burnSvc.createUnrevealedBurn(wbCId, workId);
    try {
      await burnSvc.revealBurn(wbCId, nftId, 1, rank);
      assert.fail('Reveal on the right edition');
    } catch (err) {
      if (!(err instanceof burnSvc.BadWorkError)) {
        throw err;
      }
    }
  });

  it('Cannot reveal to a minted burn', async () => {
    const { workId, editionId, rank } = await createWorkEditionBurn();
    const nftId = await burnSvc.createUnrevealedBurn(wbCId, workId);
    await sql.query(
      `UPDATE burn SET contract_id=?, nft_id=${Burn.toBurnId(editionId, rank)}
       WHERE edition_id=? AND rank=?`,
      [wbCId, editionId, rank],
    );
    try {
      await burnSvc.revealBurn(wbCId, nftId, editionId, rank);
      assert.fail('Reveal on minted burn');
    } catch (err) {
      if (!(err instanceof burnSvc.BurnAlreadyRevealedError)) {
        throw err;
      }
    }
  });
});
