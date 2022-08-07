import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import Burn from '../models/Burn.js';
import collectorSvc from '../services/CollectorService.js';
import contractSvc from '../services/ContractService.js';

const allContracts = await contractSvc.getAllContracts();

async function createOrUpdateBurn(
  contractId,
  tokenId,
  editionId,
  rank,
  collectorId,
) {
  const [rows] = await sql.query(
    'SELECT nft_id FROM burn WHERE edition_id =  ? AND rank = ?',
    [editionId, rank],
  );
  if (rows.length === 0) {
    logger.debug(`Creating burn ${tokenId}`);
    await sql.query(
      `INSERT INTO burn (contract_id, nft_id, edition_id, rank, owner_id)
       VALUES (?, ${tokenId}, ?, ?, ?)`,
      [contractId, editionId, rank, collectorId],
    );
  } else {
    logger.debug(`Updating burn ${tokenId}`);
    await sql.query(
      `UPDATE burn SET nft_id=${tokenId}, owner_id=?, contract_id=?
       WHERE edition_id = ? AND rank = ?`,
      [collectorId, contractId, editionId, rank],
    );
  }
}

async function syncBurn(contractId, tokenId, ownerId, dns) {
  const { editionId, rank } = Burn.fromBurnId(tokenId);
  logger.debug(`Sync burn ${editionId}/${rank}=${tokenId}:${ownerId}@${dns}`);
  const [rows] = await sql.query(
    `SELECT id FROM collector WHERE eth_addr = ${ownerId} AND dns = ?`,
    [dns],
  );
  let collectorId;
  if (rows.length === 0) {
    logger.debug(`Creating collector ${ownerId}`);
    const collectorInfo = await collectorSvc.createCollector({
      ethAddr: ownerId,
      name: `Mr Robot ${ownerId}`,
      description: { en: `I am ${ownerId} and I am a noob.` },
      email: `${ownerId}@wallburners.art`,
      dns,
    });
    collectorId = collectorInfo.id;
  } else {
    collectorId = rows[0].id;
  }
  await createOrUpdateBurn(contractId, tokenId, editionId, rank, collectorId);
}

async function syncToken(burn) {
  const tokenId = Burn.toBurnId(burn.editionId, burn.rank);
  let owner;
  let dns;
  let contractId;
  for (let i = 0; i < allContracts.length; i++) {
    const c = web3.PNFT[allContracts[i].id];
    if (c !== undefined) {
      try {
        // eslint-disable-next-line no-await-in-loop
        owner = await c.methods.ownerOf(tokenId).call();
        dns = allContracts[i].dns;
        contractId = allContracts[i].id;
        break;
      } catch (err) {
        logger.debug(
          `Contract ${allContracts[i].name} has no owner for ${burn.editionId}/${burn.rank}`,
        );
      }
    }
  }
  if (owner !== undefined) {
    logger.debug(
      `${burn.editionId}/${burn.rank} : ${contractId}/${tokenId} owned by ${owner}`,
    );
    await syncBurn(contractId, tokenId, owner, dns);
    return true;
  }
  logger.debug(`${burn.editionId}/${burn.rank} : ${tokenId} does not exist`);
  return false;
}

(async (argv) => {
  const currentToken = { editionId: parseInt(argv[2] ?? '1', 10), rank: 1 };
  let holes = 0;
  while (holes < 20) {
    // eslint-disable-next-line no-await-in-loop
    if (await syncToken(currentToken)) {
      holes = 0;
      currentToken.rank += 1;
    } else {
      holes += 1;
      if (holes % 4 === 0) {
        currentToken.editionId += 1;
        currentToken.rank = 1;
      } else {
        currentToken.rank += 1;
      }
    }
  }
  sql.end();
  web3.end();
})(process.argv);
