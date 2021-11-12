const logger = require('../utils/logger');
const web3 = require('../utils/web3');

const burnSvc = require('../services/BurnService');

async function handleTransfer(evt) {
  logger.debug(`Handling ${evt.tokenId} mv ${evt.from} -> ${evt.to}`);
  const burnId = web3.utils.padLeft(web3.utils.numberToHex(evt.tokenId), 64);
  burnSvc.setOwner(burnId, evt.to);
}

function handleOnSale(evt) {
  logger.debug(`Handling ${evt.tokenId} on sale at ${evt.salePrice}`);
}

function handleStopSale(evt) {
  logger.debug(`Handling sale stop of ${evt.tokenId}`);
}

web3.WBR.events.allEvents()
  .on('connected', (subscriptionId) => {
    logger.debug(`Subscribed to events with id: ${subscriptionId}`);
  })
  .on('changed', (log) => {
    logger.error(`Previous events CHANGED. FIX IT: ${JSON.stringify(log)}`);
  })
  .on('error', (error, receipt) => {
    logger.debug(`Rejected transaction: ${JSON.stringify(error)}
      ${JSON.stringify(receipt)}`);
  })
  .on('data', (log) => {
    logger.debug(`Got ${log.event} from blockchain: ${JSON.stringify(log)}`);
    if (log.event === 'Transfer') {
      handleTransfer(log.returnValues);
    } else if (log.event === 'OnSale') {
      handleOnSale(log.returnValues);
    } else if (log.event === 'StopSale') {
      handleStopSale(log.returnValues);
    } else {
      logger.debug(`Event ${log.event} ignored.`);
    }
  });
