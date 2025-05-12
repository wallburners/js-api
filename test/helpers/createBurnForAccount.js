import fs from 'fs';
import assert from 'assert';

import logger from '../../utils/logger.js';
import sql from '../../utils/db.js';

import contractSvc from '../../services/ContractService.js';

import Burn from '../../models/Burn.js';

async function waitForOwnership(contractId, tokenId, accountAddr) {
  let rows = { length: 0 };
  while (rows.length !== 1) {
    // eslint-disable-next-line no-await-in-loop
    [rows] = await sql.query(
      `SELECT owner_id FROM burn, collector
       WHERE nft_id=${tokenId} AND collector.id=burn.owner_id
       AND contract_id=?
       AND collector.eth_addr=${accountAddr}
       UNION
       SELECT eth_addr FROM burn, pending_owner
       WHERE nft_id=${tokenId}
       AND burn.edition_id=pending_owner.edition_id
       AND burn.rank=pending_owner.rank
       AND contract_id=?
       AND pending_owner.eth_addr=${accountAddr}`,
      [contractId, contractId],
    );
    // eslint-disable-next-line no-await-in-loop
    await new Promise((res) => { setTimeout(res, 10); });
  }
}

/**
 * @param {string} accountAddr Address of the account to which the
 *                 burn whould be attached.
 */
async function createBurnForAccount(accountAddr, editionId = 2) {
  let [rows] = await sql.query(
    'SELECT IFNULL(MAX(rank), 0) + 1 rank FROM burn WHERE edition_id=?',
    [editionId],
  );
  assert.strictEqual(rows.length, 1);
  let newRank = parseInt(rows[0].rank, 10);
  const contractInfo = await contractSvc.getContractByEdition(editionId);
  const contract = await contractInfo.smartContract();
  const [contractOwner] = await contract.getSigners();
  let minted = false;
  let tx;
  while (!minted) {
    logger.debug(`Minting ${editionId}/${newRank}@${contractInfo.id}`);
    try {
      // eslint-disable-next-line no-await-in-loop
      tx = await contract.connect(contractOwner).mint(editionId, newRank);
      // eslint-disable-next-line no-await-in-loop
      const rcpt = await tx.wait();
      minted = rcpt.status === 1;
    } catch (e) {
      if (/token already minted/.test(e?.reason)) {
        newRank += 1;
      } else {
        throw e;
      }
    }
  }
  logger.debug(`Minted ${editionId}/${newRank} - ${tx.hash}`);
  const tokenId = Burn.toBurnId(editionId, parseInt(newRank, 10));
  await waitForOwnership(
    contractInfo.id,
    tokenId,
    await contractOwner.getAddress(),
  );
  logger.debug(`Transfer of ${editionId}/${newRank} to ${accountAddr}`);
  const xferTx = await contract.connect(contractOwner).transferFrom(
    contractOwner,
    accountAddr,
    tokenId,
  );
  await xferTx.wait();
  rows = { length: 0 };
  await fs.promises.mkdir(
    `sample-assets/private/${editionId}`,
    { recursive: true },
  );
  const copyProm = fs.promises.copyFile(
    'sample-assets/private/1/1-certificat-authent.pdf',
    `sample-assets/private/${editionId}/${newRank}-certificat-authent.pdf`,
  );
  await waitForOwnership(contractInfo.id, tokenId, accountAddr);
  await copyProm;
  await sql.query(
    `INSERT INTO asset (edition_id, rank, type, name, mime, size_bytes)
     VALUES (?, ?, 'certificate', 'certificat-authent.pdf', 'application/pdf',
             98808)`,
    [editionId, newRank],
  );
  logger.debug(`${accountAddr} now owns new token ${editionId}/${newRank}`);
  return {
    tokenId,
    editionId: editionId.toString(),
    newRank,
    contract,
  };
}

export default createBurnForAccount;
