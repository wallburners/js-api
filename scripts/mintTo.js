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
    return false;
  }
  const contractId = await editionSvc.getContractIdForEdition(editionId);
  const contractMethods = web3.PNFT[contractId].methods;
  const contractAddress = web3.PNFT[contractId].options.address;
  const mintInvocation = contractMethods.mint(editionId, rank);
  logger.debug(`Start minting ${editionId}/${rank}`);
  let res = await sendTxWithRetry(
    mintInvocation,
    burnOp,
    config.eth.burn_op_private_key_hex,
    contractAddress,
    3,
  );
  if (!res) {
    logger.error(`Minting ${editionId}/${rank} failed. Aborting.`);
    return false;
  }
  logger.info('Mint done !');
  const tokenId = Burn.toBurnId(editionId, rank);
  logger.info(`Transfering ${editionId}/${rank}=${tokenId} to ${ethAddr}`);
  const xferInvocation = contractMethods.transferFrom(
    burnOp,
    account,
    tokenId,
  );
  res = await sendTxWithRetry(
    xferInvocation,
    burnOp,
    config.eth.burn_op_private_key_hex,
    contractAddress,
    3,
  );
  if (!res) {
    logger.error(`Transfer of ${editionId}/${rank} to ${ethAddr} failed.`);
    return false;
  }
  logger.info('Transfer done !');
  return true;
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
