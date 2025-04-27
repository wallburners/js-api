import sql from '../../utils/db.js';

import burnSvc from '../../services/BurnService.js';
import artworkSvc from '../../services/ArtworkService.js';
import editionSvc from '../../services/EditionService.js';
import contractSvc from '../../services/ContractService.js';

const wbCId = 1;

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
    gasPrice: await contract.getGasPrice(),
  });
  let rows = { length: 0 };
  while (rows.length === 0) {
    // eslint-disable-next-line no-await-in-loop
    [rows] = await sql.query(
      `SELECT owner_eth_addr FROM pending_burn
       WHERE nft_id=${nftId} AND contract_id=?
       AND owner_eth_addr=${destAddr}`,
      [contractId],
    );
  }
}

async function createBurnToReveal(
  burnCount = 1,
  workParam = {},
  destAddr = null,
) {
  const workId = await artworkSvc.createArtwork({
    name: 'Artwork to be revealed',
    rawdescription: { en: 'Work after reveal' },
    prerevealrawdescription: { en: 'Work will be revealed soon' },
    timestamp: new Date('2022-01-01').getTime() / 1000,
    contractid: wbCId,
    revealtimestamp: new Date('2122-01-01').getTime() / 1000,
    prerevealprice: '3000000000000',
    ...workParam,
  });
  const contractId = workParam?.contractid ?? wbCId;
  const editionId = await editionSvc.createEdition({
    artworkId: workId,
    description: { en: 'edition to reveal' },
  });
  //  Running in // does not work because we attribute nftIds with a select
  // => it leads to duplicate entries on primary key.
  const ranks = [];
  const nftIds = [];
  for (let i = 0; i < burnCount; i++) {
    // eslint-disable-next-line no-await-in-loop
    ranks.push(await burnSvc.createBurn(editionId));
    // eslint-disable-next-line no-await-in-loop
    const nftId = await burnSvc.createUnrevealedBurn(contractId, workId);
    nftIds.push(nftId);
    if (destAddr) {
      // eslint-disable-next-line no-await-in-loop
      await mint(contractId, nftId, destAddr);
    }
  }
  return {
    workId,
    editionId,
    ranks,
    nftIds,
  };
}

export default createBurnToReveal;
