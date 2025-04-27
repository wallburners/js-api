import logger from '../utils/logger.js';

import TechnicalError from '../utils/TechnicalError.js';

import burnSvc from '../services/BurnService.js';
import buySvc from '../services/BuyService.js';
import whitelistSvc from '../services/WhitelistService.js';
import contractSvc from '../services/ContractService.js';
import Burn from '../models/Burn.js';

const NULL_ADDR = '0x0000000000000000000000000000000000000000';
function stringify(o) {
  return JSON.stringify(
    o,
    (k, v) => (typeof v === 'bigint' ? v.toString() : v),
  );
}

async function handleTransfer(pnftContract, evt, txHash) {
  const nftId = Burn.toBurnId(evt.tokenId);
  const txReceipt = await pnftContract.getTransaction(txHash);
  logger.debug(`Tx ${txHash} was ${stringify(txReceipt)}`);
  logger.info(`Handling ${evt.tokenId}=${nftId} mv ${evt.from} -> ${evt.to}`);
  const contract = await contractSvc.getContractByAddr(txReceipt.to);
  let ownedBeforeMint = false;
  if (evt.from === NULL_ADDR) {
    try {
      ownedBeforeMint = await burnSvc.createBurnOnMint(
        contract.id,
        nftId,
        evt.to,
      );
    } catch (err) {
      logger.error(
        `create burn on mint failed for ${contract.id}/${nftId}->${evt.to}: ${err.stack}`,
      );
      throw err;
    }
  } else {
    try {
      await burnSvc.setETHOwner(contract.id, nftId, evt.to);
    } catch (err) {
      logger.error(
        `setOwner failed for ${contract.id}/${nftId}->${evt.to}@${contract.dns}: ${err.stack}`,
      );
      throw err;
    }
  }
  if (contract !== undefined && !ownedBeforeMint) {
    const price = pnftContract.getBuyPrice(txReceipt.input);
    if (price !== undefined) {
      logger.debug(`${txHash} is a BuyAtPrice from ${contract.name}`);
      const { value } = txReceipt;
      if (value !== price) {
        logger.warn(`Different Value/Price (${value}/${price}) for ${txHash}.`);
      }
      const { buyerId, workId, editionId } = await buySvc.recordETHPurchase(
        txHash,
        contract.id,
        nftId,
        evt.from === NULL_ADDR ? null : evt.from,
        evt.to,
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

async function handleMint(pnftContract, evt, txHash) {
  const burnId = Burn.toBurnId(evt.tokenId);
  const editionId = evt.editionId.toString();
  const rank = parseInt(evt.rank.toString(), 10);
  if (Number.isNaN(rank)) {
    const msg = `Invalid rank on mint : ${evt.rank}`;
    logger.error(msg);
    throw new TechnicalError(msg);
  }
  logger.info(
    `Handling mint of ${burnId}/${editionId}/${rank} - ${txHash} - NOP`,
  );
}

const allContractInfos = await contractSvc.getAllContracts();
const allContracts = await Promise.all(allContractInfos.map(
  (ci) => ci.smartContract(),
));

for (let i = 0; i < allContracts.length; i++) {
  const contract = allContracts[i];
  const { id } = allContractInfos[i];
  const allEvents = contract.allEvents();
  allEvents.on('connected', (subscriptionId) => {
    logger.debug(
      `Subscribed to events from #${id} with id: ${subscriptionId}`,
    );
  });
  allEvents.on('changed', (log) => {
    logger.error(
      `Previous events from #${id} CHANGED. FIX IT: ${stringify(log)}`,
    );
  });
  allEvents.on('error', (error, receipt) => {
    logger.error(
      `Rejected trx from #${id}: ${stringify(error)} ${stringify(receipt)}`,
    );
  });
  allEvents.on('data', async (log) => {
    logger.debug(`Got ${log.event} from #${id}: ${stringify(log)}`);
    if (log.event === 'Transfer') {
      handleTransfer(contract, log.returnValues, log.transactionHash);
    } else if (log.event === 'Mint') {
      handleMint(contract, log.returnValues, log.transactionHash);
    } else {
      logger.debug(`Event ${log.event} from contract #${id} ignored.`);
    }
  });
}
