import crypto from 'crypto';
import assert from 'assert';

import sql from '../../utils/db.js';

import burnSvc from '../../services/BurnService.js';

import createBurnToReveal from '../helpers/createBurnToReveal.js';
import data from '../helpers/data.js';

describe('Random algorithm', () => {
  const nftId = '0x0000000001';
  const toReveal = [{ contractId: data.wbCId, nftId }];
  const revealPool = [{ editionId: 1, rank: 1, burnCount: 1 }];
  for (let i = 1; i < 10000; i++) {
    revealPool.push({ editionId: 2, rank: i, burnCount: 99 });
  }

  it('Reveal attributes unique in priority', async () => {
    const decision = burnSvc.testingExport.revealShuffle(toReveal, revealPool);
    assert.strictEqual(decision.length, 1);
    assert.strictEqual(decision[0].editionId, 1);
    assert.strictEqual(decision[0].rank, 1);
    assert.strictEqual(decision[0].contractId, 1);
    assert.strictEqual(decision[0].nftId, nftId);
  });

  it('True random does not attribute unique in priority', async () => {
    const decision = burnSvc.testingExport.revealShuffle(
      toReveal,
      revealPool,
      true,
    );
    assert.strictEqual(decision.length, 1);
    //  This has a likelihood of 1/10000 to fail (the only buyer gets the
    // unique).
    assert.strictEqual(decision[0].editionId, 2);
  });
});

describe('Reveal a work', () => {
  it('Reveals the unrevealed burns in a work', async () => {
    const account = `0x${crypto.randomBytes(20).toString('hex')}`;

    const {
      workId,
      editionId,
      nftIds,
      ranks,
    } = await createBurnToReveal(7);
    await sql.query(
      `UPDATE pending_burn SET owner_eth_addr=${account}
       WHERE artwork_id=?`,
      [workId],
    );
    await burnSvc.revealArtwork(workId);
    let [rows] = await sql.query(
      'SELECT * FROM pending_burn WHERE artwork_id=?',
      [workId],
    );
    assert.strictEqual(rows.length, 0);
    [rows] = await sql.query(
      `SELECT * FROM burn, pending_owner
       WHERE burn.edition_id=?
       AND pending_owner.edition_id=burn.edition_id
       AND pending_owner.rank=burn.rank
       ORDER BY burn.rank`,
      [editionId],
    );
    assert.strictEqual(rows.length, 7);
    let remainingNftIds = nftIds;
    for (let i = 0; i < rows.length; i++) {
      assert.strictEqual(rows[i].rank, ranks[i]);
      const nftId = `0x${rows[i].nft_id.toString('hex')}`;
      assert.ok(remainingNftIds.includes(nftIds[i], `${nftId} not in list`));
      remainingNftIds = remainingNftIds.filter(
        (remainingNft) => (remainingNft !== nftIds[i]),
      );
      assert.strictEqual(`0x${rows[i].eth_addr.toString('hex')}`, account);
    }
    assert.strictEqual(remainingNftIds.length, 0);
  });

  it('Unsold unrevealed burns disappear after reveal too', async () => {
    const account = `0x${crypto.randomBytes(20).toString('hex')}`;

    const { workId, editionId, nftIds } = await createBurnToReveal(2);
    await sql.query(
      `UPDATE pending_burn SET owner_eth_addr=${account}
       WHERE artwork_id=? AND nft_id=${nftIds[0]}`,
      [workId],
    );
    await burnSvc.revealArtwork(workId);
    let [rows] = await sql.query(
      'SELECT * FROM pending_burn WHERE artwork_id=?',
      [workId],
    );
    assert.strictEqual(rows.length, 0);
    [rows] = await sql.query(
      `SELECT * FROM burn LEFT JOIN pending_owner
       ON pending_owner.edition_id=burn.edition_id
       AND pending_owner.rank=burn.rank
       WHERE burn.edition_id=?
       ORDER BY burn.rank`,
      [editionId],
    );
    assert.strictEqual(rows.length, 2);
    if (rows[0].eth_addr === null) {
      const ownedNftId = `0x${rows[1].nft_id.toString('hex')}`;
      const unsoldNftId = `0x${rows[0].nft_id.toString('hex')}`;
      assert.strictEqual(unsoldNftId, nftIds[1]);
      assert.strictEqual(ownedNftId, nftIds[0]);
    } else {
      const ownedNftId = `0x${rows[0].nft_id.toString('hex')}`;
      const unsoldNftId = `0x${rows[1].nft_id.toString('hex')}`;
      assert.strictEqual(unsoldNftId, nftIds[1]);
      assert.strictEqual(ownedNftId, nftIds[0]);
    }
  });
});
