import logger from '../utils/logger.js';
import { scriptEnd } from '../utils/script.js';

import config from '../config.js';

import Burn from '../models/Burn.js';

import burnSvc from '../services/BurnService.js';
import contractSvc from '../services/ContractService.js';

import { sendTxWithRetry } from './ethUtils.js';

async function mintTo(account, editionId, rank) {
  const work = await burnSvc.getBurnInfo(editionId, rank, null);
  const contractInfo = await contractSvc.getContractByEdition(editionId);
  const contract = await contractInfo.smartContract();
  const contractMethods = contract.methods;
  const burnOp = (await contract.privateKeyToAccount(
    `0x${config.eth.burn_op_private_key_hex}`,
  )).address;
  const ethAddr = contract.toChecksumAddress(account);
  const { collector } = work.editions[0].burns[0];
  if (collector !== undefined && collector !== null) {
    logger.warn(`${editionId}/${rank} already owned by ${collector.id}`);
    return false;
  }
  const mintInvocation = contractMethods.mint(editionId, rank);
  logger.debug(`Start minting ${editionId}/${rank}`);
  let res = await sendTxWithRetry(
    mintInvocation,
    burnOp,
    config.eth.burn_op_private_key_hex,
    contract,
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
    contract,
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
  scriptEnd();
}

(async (argv) => {
  if (argv.length !== 5) {
    help();
    return;
  }
  logger.info('Running mintTo.js with: ', argv[2], argv[3], parseInt(argv[4], 10));
  await mintTo(argv[2], argv[3], parseInt(argv[4], 10));
  scriptEnd();
})(process.argv);
