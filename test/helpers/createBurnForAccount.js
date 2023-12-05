import fs from 'fs';
import assert from 'assert';

import logger from '../../utils/logger.js';
import sql from '../../utils/db.js';
import web3 from '../../utils/web3.js';

import Burn from '../../models/Burn.js';

async function createBurnForAccount(account, editionId = 2) {
  const [contractOwner] = await web3.eth.getAccounts();
  let [rows] = await sql.query(
    'SELECT IFNULL(MAX(rank), 0) + 1 rank FROM burn WHERE edition_id=?',
    [editionId],
  );
  assert.strictEqual(rows.length, 1);
  const newRank = parseInt(rows[0].rank, 10);
  [rows] = await sql.query(
    `SELECT contract_id FROM edition, artwork
     WHERE edition.artwork_id=artwork.id AND edition.id=?`,
    [editionId],
  );
  const { contract_id: contractId } = rows[0];
  const contractMethods = web3.PNFT[contractId].methods;
  const mintInvocation = contractMethods.mint(editionId, newRank);
  let gasEstimate = await mintInvocation.estimateGas({ from: contractOwner });
  logger.debug(`Minting ${editionId}/${newRank}@${contractId}`);
  const mintTx = await mintInvocation.send({
    from: contractOwner, gas: gasEstimate,
  });
  logger.debug(`Minted ${editionId}/${newRank} - ${mintTx.transactionHash}`);
  let receipt = null;
  while (receipt === null) {
    // eslint-disable-next-line no-await-in-loop
    receipt = await web3.eth.getTransactionReceipt(mintTx.transactionHash);
  }
  const tokenId = Burn.toBurnId(editionId, parseInt(newRank, 10));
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
  while (rows.length !== 1) {
    // eslint-disable-next-line no-await-in-loop
    [rows] = await sql.query(
      `SELECT owner_id FROM burn, collector
       WHERE nft_id=${tokenId} AND collector.id=burn.owner_id
       AND contract_id=?
       AND collector.eth_addr=${account}
       UNION
       SELECT eth_addr FROM burn, pending_owner
       WHERE nft_id=${tokenId}
       AND burn.edition_id=pending_owner.edition_id
       AND burn.rank=pending_owner.rank
       AND contract_id=?
       AND pending_owner.eth_addr=${account}`,
      [contractId, contractId],
    );
    // eslint-disable-next-line no-await-in-loop
    await new Promise((res) => { setTimeout(res, 10); });
  }
  await copyProm;
  await sql.query(
    `INSERT INTO asset (edition_id, rank, type, name, mime, size_bytes)
     VALUES (?, ?, 'certificate', 'certificat-authent.pdf', 'application/pdf',
             98808)`,
    [editionId, newRank],
  );
  return { tokenId, editionId: editionId.toString(), newRank };
}

export default createBurnForAccount;
