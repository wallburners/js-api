import logger from '../utils/logger.js';
import web3 from '../utils/web3.js';

import TechnicalError from '../utils/TechnicalError.js';

import burnSvc from '../services/BurnService.js';

function toBurnId(tokenId) {
  return web3.utils.padLeft(web3.utils.numberToHex(tokenId), 64);
}

async function handleTransfer(evt) {
  const burnId = toBurnId(evt.tokenId);
  logger.info(`Handling ${burnId} move ${evt.from} -> ${evt.to}`);
  try {
    await burnSvc.setOwner(burnId, evt.to);
  } catch (err) {
    logger.error(`setOwner failed for ${burnId} -> ${evt.to} : ${err.name}`);
    throw err;
  }
}

async function handleMint(evt) {
  const burnId = toBurnId(evt.tokenId);
  const editionId = parseInt(evt.editionId.toString(), 10);
  if (Number.isNaN(editionId)) {
    const msg = `Invalid editionId on mint : ${evt.editionId}`;
    logger.error(msg);
    throw new TechnicalError(msg);
  }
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
}).on('data', (log) => {
  logger.debug(`Got ${log.event} from blockchain: ${JSON.stringify(log)}`);
  if (log.event === 'Transfer') {
    handleTransfer(log.returnValues);
  } else if (log.event === 'Mint') {
    handleMint(log.returnValues);
  } else {
    logger.debug(`Event ${log.event} ignored.`);
  }
});
