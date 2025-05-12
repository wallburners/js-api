import logger from '../utils/logger.js';
import { scriptEnd } from '../utils/script.js';

import config from '../config.js';

import Burn from '../models/Burn.js';

import burnSvc from '../services/BurnService.js';
import contractSvc from '../services/ContractService.js';

async function mintTo(accountAddr, editionId, rank) {
  const work = await burnSvc.getBurnInfo(editionId, rank, null);
  const contractInfo = await contractSvc.getContractByEdition(editionId);
  const contract = await contractInfo.smartContract();
  const burnOp = (await contract.privateKeyToSigner(
    `0x${config.eth.burn_op_private_key_hex}`,
  ));
  const { collector } = work.editions[0].burns[0];
  if (collector !== undefined && collector !== null) {
    logger.warn(`${editionId}/${rank} already owned by ${collector.id}`);
    return false;
  }
  logger.debug(`Start minting ${editionId}/${rank}`);
  try {
    const mintTx = await contract.connect(burnOp).mint(editionId, rank);
    await mintTx.wait();
  } catch (err) {
    logger.error(err);
    logger.error(`Minting ${editionId}/${rank} failed. Aborting.`);
    return false;
  }
  logger.info('Mint done !');
  const tokenId = Burn.toBurnId(editionId, rank);
  logger.info(`Transfering ${editionId}/${rank}=${tokenId} to ${accountAddr}`);
  try {
    const xferTx = await contract.connect(burnOp).transferFrom(
      await burnOp.getAddress(),
      accountAddr,
      tokenId,
    );
    await xferTx.wait();
  } catch (err) {
    logger.error(`Transfer of ${editionId}/${rank} to ${accountAddr} failed.`);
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
