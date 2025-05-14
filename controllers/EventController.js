import logger from '../utils/logger.js';
import stringifyWithBI from '../utils/stringify.js';

import TechnicalError from '../utils/TechnicalError.js';

import burnSvc from '../services/BurnService.js';
import buySvc from '../services/BuyService.js';
import whitelistSvc from '../services/WhitelistService.js';
import contractSvc from '../services/ContractService.js';
import Burn from '../models/Burn.js';

const NULL_ADDR = '0x0000000000000000000000000000000000000000';

async function handleTransfer(pnftContract, from, to, tokenId, txHash) {
  const nftId = Burn.toBurnId(tokenId);
  const tx = await pnftContract.getTransaction(txHash);
  logger.debug(`Tx ${txHash} was ${stringifyWithBI(tx)}`);
  logger.info(`Handling ${tokenId}=${nftId} mv ${from} -> ${to}`);
  const contract = await contractSvc.getContractByAddr(tx.to);
  let ownedBeforeMint = false;
  if (from === NULL_ADDR) {
    try {
      ownedBeforeMint = await burnSvc.createBurnOnMint(
        contract.id,
        nftId,
        to,
      );
    } catch (err) {
      logger.error(
        `create burn on mint failed for ${contract.id}/${nftId}->${to}: ${err.stack}`,
      );
      throw err;
    }
  } else {
    try {
      await burnSvc.setETHOwner(contract.id, nftId, to);
    } catch (err) {
      logger.error(
        `setOwner failed for ${contract.id}/${nftId}->${to}@${contract.dns}: ${err.stack}`,
      );
      throw err;
    }
  }
  if (contract !== undefined && !ownedBeforeMint) {
    const price = pnftContract.getBuyPrice(tx);
    if (price !== undefined) {
      logger.debug(`${txHash} is a BuyAtPrice from ${contract.name}`);
      const { value } = tx;
      if (value !== price) {
        logger.warn(`Different Value/Price (${value}/${price}) for ${txHash}.`);
      }
      const { buyerId, workId, editionId } = await buySvc.recordETHPurchase(
        txHash,
        contract.id,
        nftId,
        from === NULL_ADDR ? null : from,
        to,
        price,
      );
      if (editionId) {
        await whitelistSvc.invalidateOnPurchase(editionId, buyerId, price);
      } else {
        await whitelistSvc.invalidateOnUnrevealedPurchase(
          workId,
          buyerId,
          price,
        );
      }
    }
  }
}

async function handleMint(pnftContract, tokenId, editionId, rank, txHash) {
  const burnId = Burn.toBurnId(tokenId);
  const rnk = parseInt(rank.toString(), 10);
  if (Number.isNaN(rnk)) {
    const msg = `Invalid rank on mint : ${rank}`;
    logger.error(msg);
    throw new TechnicalError(msg);
  }
  logger.info(
    `Handling mint of ${burnId}/${editionId}/${rnk} - ${txHash} - NOP`,
  );
}

const allContractInfos = await contractSvc.getAllContracts();
const allContracts = await Promise.all(allContractInfos.map(
  (ci) => ci.smartContract(),
));

for (let i = 0; i < allContracts.length; i++) {
  const contract = allContracts[i];
  const { id } = allContractInfos[i];
  contract.on('Transfer', (from, to, tokenId, evt) => {
    logger.debug('Transfer received');
    handleTransfer(
      contract,
      from,
      to,
      tokenId,
      evt.log.transactionHash,
    ).then(() => {
      logger.debug('Transfer processed');
    }).catch((err) => {
      logger.error('Problem handling transfer.', err);
    });
  }).then(() => {
    logger.info(`Registered Transfer listener on contract ${id}`);
  });
  contract.on('Mint', (tokenId, editionId, rank, evt) => {
    logger.debug('Mint received!');
    handleMint(
      contract,
      tokenId,
      editionId,
      rank,
      evt.log.transactionHash,
    ).then(() => {
      logger.debug('Mint processed');
    }).catch((err) => {
      logger.error('Problem handling mint.', err);
    });
  }).then(() => {
    logger.info(`Registered Mint listener on contract ${id}`);
  });
}
