import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import config from '../config.js';

import Burn from '../models/Burn.js';

import burnSvc from '../services/BurnService.js';

async function xferTo(account, editionId, rank) {
  const burnOp = web3.eth.accounts.privateKeyToAccount(
    config.eth.burn_op_private_key_hex,
  ).address;
  const ethAddr = web3.utils.toChecksumAddress(account);
  const work = await burnSvc.getBurnInfo(editionId, rank, null);
  logger.info(`Transfering ${work.name} by ${work.artists[0].name}`);
  let receipt = null;
  const tokenId = Burn.toBurnId(editionId, rank);
  logger.info(`Transfering ${editionId}/${rank}=${tokenId} to ${ethAddr}`);
  const xferInvocation = web3.WBR.methods.transferFrom(
    burnOp,
    account,
    tokenId,
  );
  const gasEstimate = await xferInvocation.estimateGas({ from: burnOp });
  const signedXferTx = await web3.eth.accounts.signTransaction({
    from: burnOp,
    to: config.eth.WB_address,
    gas: gasEstimate,
    data: xferInvocation.encodeABI(),
  }, config.eth.burn_op_private_key_hex);
  logger.info(`Transfer tx is ${signedXferTx.transactionHash}`);
  const xferTx = await web3.eth.sendSignedTransaction(
    signedXferTx.rawTransaction,
  );
  receipt = null;
  while (receipt === null) {
    // eslint-disable-next-line no-await-in-loop
    receipt = await web3.eth.getTransactionReceipt(xferTx.transactionHash);
    // eslint-disable-next-line no-await-in-loop
    await new Promise((res) => { setTimeout(res, 100); });
  }
  logger.info('Transfer done !');
}

function help() {
  process.stdout.write('node scripts/transferTo.js ethAddr editionId rank');
  sql.end();
  web3.end();
}

(async (argv) => {
  if (argv.length !== 5) {
    help();
    return;
  }
  await xferTo(argv[2], argv[3], parseInt(argv[4], 10));
  sql.end();
  web3.end();
})(process.argv);
