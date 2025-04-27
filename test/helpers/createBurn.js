import sql from '../../utils/db.js';

import Burn from '../../models/Burn.js';

import burnSvc from '../../services/BurnService.js';
import artworkSvc from '../../services/ArtworkService.js';
import editionSvc from '../../services/EditionService.js';
import contractSvc from '../../services/ContractService.js';

import data from './data.js';

async function mint(contractId, nftId, destAddr) {
  const contractInfo = await contractSvc.getContractById(contractId);
  const contract = await contractInfo.smartContract();
  const [contractOwner] = await contract.getAccounts();
  const contractMethods = contract.methods;
  const mintInvocation = contractMethods.mint(0, contract.toNumber(nftId));
  let gasEstimate = await mintInvocation.estimateGas({ from: contractOwner });
  await mintInvocation.send({
    from: contractOwner,
    gas: gasEstimate,
  });
  const xferInvocation = contractMethods.safeTransferFrom(
    contractOwner,
    destAddr,
    nftId,
  );
  gasEstimate = await xferInvocation.estimateGas({ from: contractOwner });
  await xferInvocation.send({
    from: contractOwner,
    gas: gasEstimate,
  });
  let rows = { length: 0 };
  while (rows.length === 0) {
    // eslint-disable-next-line no-await-in-loop
    [rows] = await sql.query(
      `SELECT owner_eth_addr FROM burn
       WHERE nft_id=${nftId} AND contract_id=?
       AND owner_eth_addr=${destAddr}`,
      [contractId],
    );
  }
}

async function createBurn(
  burnCount = 1,
  workParam = {},
  destAddr = null,
) {
  const workId = await artworkSvc.createArtwork({
    name: 'Work for test',
    rawdescription: { en: 'Work to be tested' },
    timestamp: new Date('2022-01-01').getTime() / 1000,
    contractid: data.wbCId,
    ...workParam,
  });
  const contractId = workParam?.contractid ?? data.wbCId;
  const editionId = await editionSvc.createEdition({
    artworkId: workId,
    description: { en: 'edition to be tested' },
  });
  const ranks = [];
  for (let i = 0; i < burnCount; i++) {
    // eslint-disable-next-line no-await-in-loop
    const rank = await burnSvc.createBurn(editionId);
    ranks.push(rank);
    if (destAddr) {
      // eslint-disable-next-line no-await-in-loop
      await mint(contractId, Burn.toBurnId(editionId, rank), destAddr);
    }
  }
  return {
    workId,
    editionId,
    ranks,
  };
}

export default createBurn;
