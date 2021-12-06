import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import collectorSvc from '../services/CollectorService.js';

async function createOrUpdateBurn(tokenId, editionId, rank, collectorId) {
  const [rows] = await sql.query(
    'SELECT nft_id FROM burn WHERE edition_id =  ? AND rank = ?',
    [editionId, rank],
  );
  if (rows.length === 0) {
    logger.debug(`Creating burn ${tokenId}`);
    await sql.query(
      `INSERT INTO burn (nft_id, edition_id, rank, owner_id)
       VALUES (${tokenId}, ?, ?, ?)`,
      [editionId, rank, collectorId],
    );
  } else {
    logger.debug(`Updating burn ${tokenId}`);
    await sql.query(
      `UPDATE burn SET nft_id=${tokenId}, owner_id=?
       WHERE edition_id = ? AND rank = ?`,
      [collectorId, editionId, rank],
    );
  }
}

async function syncBurn(tokenId, ownerId) {
  const rank = parseInt(tokenId.slice(-8), 16);
  const editionId = parseInt(tokenId.slice(2, -8), 16);
  logger.debug(`Sync burn ${editionId}/${rank}=${tokenId}@${ownerId}`);
  const [rows] = await sql.query(
    `SELECT id FROM collector WHERE eth_addr = ${ownerId}`,
  );
  let collectorId;
  if (rows.length === 0) {
    logger.debug(`Creating collector ${ownerId}`);
    const collectorInfo = await collectorSvc.createCollector({
      ethAddr: ownerId,
      name: `Mr ${ownerId}`,
      description: { en: `I am ${ownerId} and I am a noob.` },
      email: `${ownerId}@wallburners.art`,
    });
    collectorId = collectorInfo.id;
  } else {
    collectorId = rows[0].id;
  }
  await createOrUpdateBurn(tokenId, editionId, rank, collectorId);
}

async function syncTokenByIndex(idx) {
  const tokenId = web3.utils.padLeft(web3.utils.numberToHex(
    await web3.WBR.methods.tokenByIndex(idx).call(),
  ), 64);
  const owner = await web3.WBR.methods.ownerOf(tokenId).call();
  logger.debug(`${idx} : ${tokenId} owned by ${owner}`);
  await syncBurn(tokenId, owner);
}

(async () => {
  const tokenCount = await web3.WBR.methods.totalSupply().call();
  const oneSync = new Array(tokenCount);
  for (let i = 0; i < tokenCount; i++) {
    oneSync[i] = syncTokenByIndex(i);
  }
  await Promise.all(oneSync);
  sql.end();
  web3.currentProvider.disconnect();
})(process.argv);
