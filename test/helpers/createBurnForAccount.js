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

async function createBurnForAccount(account, editionId = 2) {
  let [rows] = await sql.query(
    'SELECT IFNULL(MAX(rank), 0) + 1 rank FROM burn WHERE edition_id=?',
    [editionId],
  );
  assert.strictEqual(rows.length, 1);
  let newRank = parseInt(rows[0].rank, 10);
  const contractInfo = await contractSvc.getContractByEdition(editionId);
  const contract = await contractInfo.smartContract();
  const [contractOwner] = await contract.getAccounts();
  const contractMethods = contract.methods;
  let mintInvocation;
  let gasEstimate = 0;
  while (gasEstimate === 0) {
    mintInvocation = contractMethods.mint(editionId, newRank);
    logger.debug(`Minting ${editionId}/${newRank}@${contractInfo.id}`);
    try {
      // eslint-disable-next-line no-await-in-loop
      gasEstimate = await mintInvocation.estimateGas({ from: contractOwner });
    } catch (e) {
      if (/token already minted/.test(e.cause.message)) {
        newRank += 1;
      } else {
        throw e;
      }
    }
  }
  const mintTx = await mintInvocation.send({
    from: contractOwner, gas: gasEstimate,
  });
  logger.debug(`Minted ${editionId}/${newRank} - ${mintTx.transactionHash}`);
  let receipt = null;
  while (receipt === null) {
    // eslint-disable-next-line no-await-in-loop
    receipt = await contract.getTransactionReceipt(mintTx.transactionHash);
  }
  const tokenId = Burn.toBurnId(editionId, parseInt(newRank, 10));
  await waitForOwnership(contractInfo.id, tokenId, contractOwner);
  const xferInvocation = contractMethods.transferFrom(
    contractOwner,
    account,
    tokenId,
  );
  gasEstimate = await xferInvocation.estimateGas({ from: contractOwner });
  logger.debug(`Transfer of ${editionId}/${newRank} to ${account}`);
  await xferInvocation.send({ from: contractOwner, gas: gasEstimate });
  rows = { length: 0 };
  await fs.promises.mkdir(
    `sample-assets/private/${editionId}`,
    { recursive: true },
  );
  const copyProm = fs.promises.copyFile(
    'sample-assets/private/1/1-certificat-authent.pdf',
    `sample-assets/private/${editionId}/${newRank}-certificat-authent.pdf`,
  );
  await waitForOwnership(contractInfo.id, tokenId, account);
  await copyProm;
  await sql.query(
    `INSERT INTO asset (edition_id, rank, type, name, mime, size_bytes)
     VALUES (?, ?, 'certificate', 'certificat-authent.pdf', 'application/pdf',
             98808)`,
    [editionId, newRank],
  );
  logger.debug(`${account} now owns new token ${editionId}/${newRank}`);
  return {
    tokenId,
    editionId: editionId.toString(),
    newRank,
    contract,
  };
}

export default createBurnForAccount;
