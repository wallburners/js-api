import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import config from '../config.js';

import Burn from '../models/Burn.js';

import burnSvc from '../services/BurnService.js';
import editionSvc from '../services/EditionService.js';

import { sendTxWithRetry } from './ethUtils.js';

async function mintTo(account, editionId, rank) {
  const burnOp = web3.eth.accounts.privateKeyToAccount(
    config.eth.burn_op_private_key_hex,
  ).address;
  const ethAddr = web3.utils.toChecksumAddress(account);
  const work = await burnSvc.getBurnInfo(editionId, rank, null);
  const { collector } = work.editions[0].burns[0];
  if (collector !== undefined && collector !== null) {
    logger.warn(`${editionId}/${rank} already owned by ${collector.id}`);
    return;
  }
  const contractId = await editionSvc.getContractIdForEdition(editionId);
  const contractMethods = web3.PNFT[contractId].methods;
  const contractAddress = web3.PNFT[contractId].options.address;
  const mintInvocation = contractMethods.mint(editionId, rank);
  let gasEstimate = await mintInvocation.estimateGas({ from: burnOp });
  logger.debug(`Start minting ${editionId}/${rank}`);
  const tx = {
    from: burnOp,
    to: contractAddress,
    gas: gasEstimate,
    data: mintInvocation.encodeABI(),
  };
  const signedMintTx = await web3.eth.accounts.signTransaction(
    tx,
    config.eth.burn_op_private_key_hex,
  );
  logger.info(`Minting tx is ${signedMintTx.transactionHash}\n`);
  await sendTxWithRetry(signedMintTx, 2);
  logger.debug('Minting done !');
  const tokenId = Burn.toBurnId(editionId, rank);
  logger.info(`Transfering ${editionId}/${rank}=${tokenId} to ${ethAddr}`);
  const xferInvocation = contractMethods.transferFrom(
    burnOp,
    account,
    tokenId,
  );
  gasEstimate = await xferInvocation.estimateGas({ from: burnOp });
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
  process.stdout.write('node scripts/mintTo.js ethAddr editionId rank\n');
  sql.end();
  web3.end();
}

(async (argv) => {
  if (argv.length !== 5) {
    help();
    return;
  }
  await mintTo(argv[2], argv[3], parseInt(argv[4], 10));
  sql.end();
  web3.end();
})(process.argv);
