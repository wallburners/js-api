import sql from '../utils/db.js';
import logger from '../utils/logger.js';

import NotFoundError from '../utils/NotFoundError.js';

import buySvc from './BuyService.js';

class BadContractError extends Error {}
class BadWorkError extends Error {}
class BurnAlreadyRevealedError extends Error {}

async function revealBurn(contractId, nftId, editionId, rank) {
  logger.debug(`Reveal burn: ${contractId}/${nftId} => ${editionId}/${rank}`);
  const getPBProm = sql.query(
    `SELECT * FROM pending_burn
     WHERE contract_id=? AND nft_id=${nftId}`,
    [contractId],
  );
  const [bRows] = await sql.query(
    `SELECT artwork_id, edition_id, contract_id, nft_id
     FROM edition LEFT JOIN burn ON burn.edition_id=edition.id AND rank=?
     WHERE edition.id=?`,
    [rank, editionId],
  );
  const [pbRows] = await getPBProm;
  if (pbRows.length === 0) {
    throw new NotFoundError(`No burn to reveal for ${contractId}/${nftId}`);
  }
  if (bRows.length === 0) {
    throw new NotFoundError(`Edition to reveal (${editionId}) does not exist`);
  }
  if (bRows[0].edition_id === null) {
    throw new NotFoundError(
      `Burn to reveal (${editionId}/${rank}) does not exist`,
    );
  }
  if (bRows[0].artwork_id !== pbRows[0].artwork_id) {
    throw new BadWorkError(`Different works for burn to reveal (${bRows[0].artwork_id}) and pending (${pbRows[0].artwork_id})`);
  }
  if (bRows[0].contract_id !== null && bRows[0].contract_id !== contractId) {
    throw new BadContractError(`Different contract for burn to reveal (${bRows[0].contract_id}) and pending (${contractId})`);
  }
  if (
    bRows[0].nft_id !== null && `0x${bRows[0].nft_id.toString('hex')}` !== nftId
  ) {
    throw new BurnAlreadyRevealedError(`Different nftId for burn to reveal (${bRows[0].nft_id.toString('hex')}) and pending (${nftId})`);
  }
  const setBurnClause = ['show_owner=?'];
  const boundParams = [pbRows[0].show_owner];
  let res;
  let newNftId = null;
  if (pbRows[0].owner_id) {
    setBurnClause.push('owner_id=?');
    boundParams.push(pbRows[0].owner_id);
    if (pbRows[0].owner_eth_addr === null) {
      logger.info(
        `Pending burn (${contractId}/${nftId}) not minted: reset nftId`,
      );
    } else {
      newNftId = nftId;
      setBurnClause.push(`nft_id=${nftId}`);
      setBurnClause.push('contract_id=?');
      boundParams.push(contractId);
    }
  } else if (pbRows[0].owner_eth_addr) {
    newNftId = nftId;
    setBurnClause.push(`nft_id=${nftId}`);
    setBurnClause.push('contract_id=?');
    boundParams.push(contractId);
    const addr = `0x${pbRows[0].owner_eth_addr.toString('hex')}`;
    logger.info(`Pending burn (${contractId}/${nftId}) owned by non-collector`);
    const queryPO = `INSERT INTO pending_owner (edition_id, rank, eth_addr)
                     VALUES (?, ?, ${addr})
                     ON DUPLICATE KEY UPDATE eth_addr=${addr}`;
    [res] = await sql.query(queryPO, [editionId, rank]);
    sql.checkInsertDupResult(
      res,
      `insert pending owner ${addr} for ${editionId}/${rank}`,
    );
  }
  // TODO: await sql.query('START TRANSACTION');
  // This opens a pandora box on db.js and closing connections...
  const query = `UPDATE burn SET ${setBurnClause.join(',')}
                 WHERE edition_id=? AND rank=?`;
  logger.debug(`Updating burn: ${query} ${[...boundParams, editionId, rank]}`);
  [res] = await sql.query(
    query,
    [...boundParams, editionId, rank],
  );
  sql.checkUpdateResult(
    res,
    `Transfer pending burn ${contractId}/${nftId} to ${editionId}/${rank}`,
  );
  [res] = await sql.query(
    `DELETE FROM pending_burn WHERE contract_id=? AND nft_id=${nftId}`,
    [contractId],
  );
  sql.checkDelete(
    res,
    `Delete pending burn ${contractId}/${nftId} after transfer`,
  );
  await buySvc.revealPurchase(contractId, nftId, newNftId, editionId, rank);
  // TODO: await sql.query('COMMIT');
}

/* Randomize array in-place using Durstenfeld shuffle algorithm */
function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
}

function revealShuffle(toReveal, revealPool, trueRandom) {
  if (trueRandom) {
    shuffle(revealPool);
  } else {
    revealPool.sort((a, b) => (a.burnCount - b.burnCount));
  }
  shuffle(toReveal);
  return toReveal.map((o, idx) => ({
    ...o,
    editionId: revealPool[idx].editionId,
    rank: revealPool[idx].rank,
  }));
}

async function revealArtwork(workId, trueRandom = true) {
  const promisePB = sql.query(
    `SELECT contract_id, nft_id
     FROM pending_burn
     WHERE ( owner_eth_addr IS NOT NULL OR owner_id IS NOT NULL )
     AND artwork_id=?`,
    [workId],
  );
  const [rowsB] = await sql.query(
    `SELECT edition.id, rank,
            (SELECT COUNT(*) FROM burn b2 WHERE b2.edition_id=edition.id) bc
     FROM burn, edition
     WHERE burn.edition_id=edition.id
     AND edition.artwork_id=?`,
    [workId],
  );
  const [rowsPB] = await promisePB;
  const toReveal = rowsPB.map((r) => ({
    contractId: r.contract_id,
    nftId: `0x${r.nft_id.toString('hex')}`,
  }));
  const revealPool = rowsB.map((r) => ({
    editionId: r.id,
    rank: r.rank,
    burnCount: r.bc,
  }));
  const revealDecision = revealShuffle(toReveal, revealPool, trueRandom);
  await Promise.all(revealDecision.map(
    (d) => revealBurn(d.contractId, d.nftId, d.editionId, d.rank),
  ));
  const maxDel = revealPool.length - toReveal.length;
  const [res] = await sql.query(
    'DELETE FROM pending_burn WHERE artwork_id=?  LIMIT ?',
    [workId, maxDel],
  );
  if (res.affectedRows !== maxDel) {
    logger.warn(
      `Did not delete exactly ${maxDel} pending_burn: ${JSON.stringify(res)}`,
    );
  }
}

export default {
  BadContractError,
  BadWorkError,
  BurnAlreadyRevealedError,
  revealArtwork,
  testingExport: {
    revealShuffle,
    revealBurn,
  },
};
