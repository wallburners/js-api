import logger from '../utils/logger.js';
import web3 from '../utils/web3.js';

import TechnicalError from '../utils/TechnicalError.js';

import burnSvc from '../services/BurnService.js';
import Burn from '../models/Burn.js';

async function handleTransfer(evt) {
  const burnId = Burn.toBurnId(evt.tokenId);
  logger.info(`Handling ${evt.tokenId}/${burnId} mv ${evt.from} -> ${evt.to}`);
  try {
    await burnSvc.setOwner(burnId, evt.to);
  } catch (err) {
    logger.error(`setOwner failed for ${burnId} -> ${evt.to} : ${err.name}`);
    throw err;
  }
}

async function handleMint(evt) {
  const burnId = Burn.toBurnId(evt.tokenId);
  const editionId = evt.editionId.toString();
  const rank = parseInt(evt.rank.toString(), 10);
  if (Number.isNaN(rank)) {
    const msg = `Invalid rank on mint : ${evt.rank}`;
    logger.error(msg);
    throw new TechnicalError(msg);
  }
  logger.info(`Handling mint of ${burnId}/${editionId}/${rank}`);
  try {
    await burnSvc.createOrUpdateBurn(burnId, editionId, rank);
  } catch (err) {
    logger.error(`Creating burn failed for ${burnId}/${editionId}/${rank}`);
    throw err;
  }
}

const allEvents = web3.WBR.events.allEvents();
allEvents.on('connected', (subscriptionId) => {
  logger.debug(`Subscribed to events with id: ${subscriptionId}`);
}).on('changed', (log) => {
  logger.error(`Previous events CHANGED. FIX IT: ${JSON.stringify(log)}`);
}).on('error', (error, receipt) => {
  logger.debug(`Rejected transaction: ${JSON.stringify(error)}
    ${JSON.stringify(receipt)}`);
}).on('data', async (log) => {
  logger.debug(`Got ${log.event} from blockchain: ${JSON.stringify(log)}`);
  const txReceipt = await web3.eth.getTransaction(log.transactionHash);
  logger.debug(`Tx ${log.transactionHash} was ${JSON.stringify(txReceipt)}`);
  if (log.event === 'Transfer') {
    handleTransfer(log.returnValues);
  } else if (log.event === 'Mint') {
    handleMint(log.returnValues);
  } else {
    logger.debug(`Event ${log.event} ignored.`);
  }
});
