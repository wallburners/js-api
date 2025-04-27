import logger from '../utils/logger.js';

async function waitForReceipt(contract, txHash, count = 100) {
  let receipt = null;
  let left = count;
  while (receipt === null && left > 0) {
    // eslint-disable-next-line no-await-in-loop
    receipt = await contract.getTransactionReceipt(txHash);
    // eslint-disable-next-line no-await-in-loop
    await new Promise((res) => { setTimeout(res, 200); });
    left -= 1;
  }
  return receipt !== null;
}

async function sendTxWithRetry(invoke, from, privKey, contract, attempts) {
  const gasEstimate = await invoke.estimateGas({ from });
  const tx = {
    from,
    to: contract.address,
    gas: gasEstimate,
    gasPrice: await contract.getGasPrice(),
    data: invoke.encodeABI(),
  };
  let left = attempts;
  let signedTx;
  while (left > 0) {
    // eslint-disable-next-line no-await-in-loop
    signedTx = await contract.signTransaction(tx, privKey);
    try {
      logger.debug(`Sending Tx ${signedTx.transactionHash} - (${left})`);
      // eslint-disable-next-line no-await-in-loop
      await contract.sendSignedTransaction(signedTx.rawTransaction);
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
      // Redo gas estiamte as this is likely whyit went wrong.
      // eslint-disable-next-line no-await-in-loop
      tx.gas = await invoke.estimateGas({ from });
    }
    // eslint-disable-next-line no-await-in-loop
    const OK = await waitForReceipt(contract, signedTx.transactionHash, 300);
    if (OK) {
      logger.debug(`Tx ${signedTx.transactionHash} is OK`);
      return true;
    }
    left -= 1;
  }
  logger.error('Exhausted attempts for transaction');
  return false;
}

export { sendTxWithRetry, waitForReceipt };
