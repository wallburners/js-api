import logger from '../utils/logger.js';
import web3 from '../utils/web3.js';

async function waitForReceipt(txHash, count = 100) {
  let receipt = null;
  let left = count;
  while (receipt === null && left > 0) {
    // eslint-disable-next-line no-await-in-loop
    receipt = await web3.eth.getTransactionReceipt(txHash);
    // eslint-disable-next-line no-await-in-loop
    await new Promise((res) => { setTimeout(res, 200); });
    left -= 1;
  }
  return receipt !== null;
}

async function sendTxWithRetry(signedTx, attempts) {
  let left = attempts;
  while (left > 0) {
    try {
      logger.debug(`Sending Tx ${signedTx.transactionHash} - (${left})`);
      // eslint-disable-next-line no-await-in-loop
      await web3.eth.sendSignedTransaction(signedTx.rawTransaction);
      logger.debug(`Tx ${signedTx.transactionHash} waiting for receipt`);
    } catch (err) {
      if (/Transaction was not mined/.test(err.message)) {
        logger.debug(`Tx ${signedTx.transactionHash} not mined`);
      } else if (/already known/.test(err.message)) {
        logger.debug(`Tx ${signedTx.transactionHash} already known`);
      } else {
        logger.error(err.stack);
        throw err;
      }
    }
    // eslint-disable-next-line no-await-in-loop
    const OK = await waitForReceipt(signedTx.transactionHash, 300);
    if (OK) {
      return;
    }
    left -= 1;
  }
  logger.error(`Exhausted attempts for ${signedTx.transactionHash}`);
}

export { sendTxWithRetry, waitForReceipt };
