import logger from '../utils/logger.js';
import web3 from '../utils/web3.js';

import TechnicalError from '../utils/TechnicalError.js';

import burnSvc from '../services/BurnService.js';
import buySvc from '../services/BuyService.js';
import whitelistSvc from '../services/WhitelistService.js';
import contractSvc from '../services/ContractService.js';
import Burn from '../models/Burn.js';

const [BUY_AT_PRICE] = web3.PNFT[1].options.jsonInterface.filter(
  (x) => x.name === 'buyAtPrice',
);

const NULL_ADDR = '0x0000000000000000000000000000000000000000';
async function handleTransfer(evt, txHash) {
  const nftId = Burn.toBurnId(evt.tokenId);
  const txReceipt = await web3.eth.getTransaction(txHash);
  logger.debug(`Tx ${txHash} was ${JSON.stringify(txReceipt)}`);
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
  if (txReceipt.input.indexOf(BUY_AT_PRICE.signature) === 0
    && contract !== undefined && !ownedBeforeMint) {
    logger.debug(`${txHash} is a BuyAtPrice from ${contract.name}`);
    const { price } = web3.eth.abi.decodeParameters(
      BUY_AT_PRICE.inputs,
      txReceipt.input.slice(BUY_AT_PRICE.signature.length),
    );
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
      await whitelistSvc.invalidateOnUnrevealedPurchase(workId, buyerId, price);
    }
  }
}

async function handleMint(evt, txHash) {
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

for (let i = 0; i < web3.PNFT.length; i++) {
  if (web3.PNFT[i] !== undefined) {
    const allEvents = web3.PNFT[i].events.allEvents();
    allEvents.on('connected', (subscriptionId) => {
      logger.debug(
        `Subscribed to events from #${i} with id: ${subscriptionId}`,
      );
    }).on('changed', (log) => {
      logger.error(
        `Previous events from #${i} CHANGED. FIX IT: ${JSON.stringify(log)}`,
      );
    }).on('error', (error, receipt) => {
      logger.debug(
        `Rejected trx from #${i}: ${JSON.stringify(error)} ${JSON.stringify(receipt)}`,
      );
    }).on('data', async (log) => {
      logger.debug(`Got ${log.event} from #${i}: ${JSON.stringify(log)}`);
      if (log.event === 'Transfer') {
        handleTransfer(log.returnValues, log.transactionHash);
      } else if (log.event === 'Mint') {
        handleMint(log.returnValues, log.transactionHash);
      } else {
        logger.debug(`Event ${log.event} from contract #${i} ignored.`);
      }
    });
  }
}
