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
    let tx;
    try {
      logger.debug(`Sending Tx ${signedTx.transactionHash} - (${left})`);
      // eslint-disable-next-line no-await-in-loop
      tx = await web3.eth.sendSignedTransaction(signedTx.rawTransaction);
      logger.debug(`Tx ${signedTx.transactionHash} waiting for receipt`);
      // eslint-disable-next-line no-await-in-loop
      const OK = await waitForReceipt(tx.transactionHash);
      if (OK) {
        return;
      }
      left -= 1;
    } catch (err) {
      if (/Transaction was not mined/.test(err.message)) {
        logger.debug(`Tx ${signedTx.transactionHash} not mined`);
        // eslint-disable-next-line no-await-in-loop
        const OK = await waitForReceipt(signedTx.transactionHash, 300);
        if (OK) {
          return;
        }
        left -= 1;
      } else {
        throw err;
      }
    }
  }
}

export { sendTxWithRetry, waitForReceipt };
