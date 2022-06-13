import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import config from '../config.js';

import Burn from '../models/Burn.js';

import burnSvc from '../services/BurnService.js';
import editionSvc from '../services/EditionService.js';

import { sendTxWithRetry } from './ethUtils.js';

async function xferTo(account, editionId, rank) {
  const burnOp = web3.eth.accounts.privateKeyToAccount(
    config.eth.burn_op_private_key_hex,
  ).address;
  const ethAddr = web3.utils.toChecksumAddress(account);
  const work = await burnSvc.getBurnInfo(editionId, rank, null);
  logger.info(`Transfering ${work.name} by ${work.artists?.[0]?.name}`);
  const tokenId = Burn.toBurnId(editionId, rank);
  logger.info(`Transfering ${editionId}/${rank}=${tokenId} to ${ethAddr}`);
  const contractId = await editionSvc.getContractIdForEdition(editionId);
  const contractMethods = web3.PNFT[contractId].methods;
  const contractAddress = web3.PNFT[contractId].options.address;
  const xferInvocation = contractMethods.transferFrom(
    burnOp,
    account,
    tokenId,
  );
  const gasEstimate = await xferInvocation.estimateGas({ from: burnOp });
  const signedXferTx = await web3.eth.accounts.signTransaction({
    from: burnOp,
    to: contractAddress,
    gas: gasEstimate,
    data: xferInvocation.encodeABI(),
  }, config.eth.burn_op_private_key_hex);
  logger.info(`Transfer tx is ${signedXferTx.transactionHash}`);
  await sendTxWithRetry(signedXferTx, 2);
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
