import logger from '../utils/logger.js';
import { scriptEnd } from '../utils/script.js';

import config from '../config.js';

import Burn from '../models/Burn.js';

import burnSvc from '../services/BurnService.js';
import contractSvc from '../services/ContractService.js';

import { sendTxWithRetry } from './ethUtils.js';

async function xferTo(account, editionId, rank) {
  const contractInfo = await contractSvc.getContractByEdition(editionId);
  const contract = await contractInfo.smartContract();
  const contractMethods = contract.methods;
  const burnOp = (await contract.privateKeyToAccount(
    `0x${config.eth.burn_op_private_key_hex}`,
  )).address;
  const ethAddr = contract.toChecksumAddress(account);
  const work = await burnSvc.getBurnInfo(editionId, rank, null);
  logger.info(`Transfering ${work.name} by ${work.artists?.[0]?.name}`);
  const tokenId = Burn.toBurnId(editionId, rank);
  logger.info(`Transfering ${editionId}/${rank}=${tokenId} to ${ethAddr}`);
  const xferInvocation = contractMethods.transferFrom(
    burnOp,
    account,
    tokenId,
  );
  const res = await sendTxWithRetry(
    xferInvocation,
    burnOp,
    config.eth.burn_op_private_key_hex,
    contract,
    3,
  );
  if (!res) {
    logger.error(`Transfer of ${editionId}/${rank} to ${account} failed.`);
    return false;
  }
  logger.info('Transfer done !');
  return true;
}

function help() {
  process.stdout.write('node scripts/transferTo.js ethAddr editionId rank');
  scriptEnd();
}

(async (argv) => {
  if (argv.length !== 5) {
    help();
    return;
  }
  await xferTo(argv[2], argv[3], parseInt(argv[4], 10));
  scriptEnd();
})(process.argv);
