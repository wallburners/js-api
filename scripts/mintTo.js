import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import config from '../config.js';

import Burn from '../models/Burn.js';

import burnSvc from '../services/BurnService.js';
import collectorSvc from '../services/CollectorService.js';

async function mintTo(account, editionId, rank) {
  const burnOp = web3.eth.accounts.privateKeyToAccount(
    config.eth.burn_op_private_key_hex,
  ).address;
  const ethAddr = web3.utils.toChecksumAddress(account);
  const work = await burnSvc.getBurnInfo(editionId, rank, null);
  let { collector } = work.editions[0].burns[0];
  if (collector !== undefined && collector !== null) {
    logger.warn(`${editionId}/${rank} already owned by ${collector.id}`);
    return;
  }
  collector = await collectorSvc.getCollectorByWallet(ethAddr);
  logger.info('Found collector. It is OK to mint to him.');
  const mintInvocation = web3.WBR.methods.mint(editionId, rank);
  let gasEstimate = await mintInvocation.estimateGas({ from: burnOp });
  logger.debug(`Start minting ${editionId}/${rank}`);
  const tx = {
    from: burnOp,
    to: config.eth.WB_address,
    gas: gasEstimate,
    data: mintInvocation.encodeABI(),
  };
  const signedMintTx = await web3.eth.accounts.signTransaction(
    tx,
    config.eth.burn_op_private_key_hex,
  );
  const mintTx = await web3.eth.sendSignedTransaction(
    signedMintTx.rawTransaction,
  );
  logger.info(`Minting tx is ${mintTx.transactionHash}\n`);
  let receipt = null;
  while (receipt === null) {
    // eslint-disable-next-line no-await-in-loop
    receipt = await web3.eth.getTransactionReceipt(mintTx.transactionHash);
    // eslint-disable-next-line no-await-in-loop
    await new Promise((res) => { setTimeout(res, 100); });
  }
  logger.debug('Minting done !');
  const tokenId = Burn.toBurnId(editionId, rank);
  logger.info(`Transfering ${editionId}/${rank}=${tokenId} to ${ethAddr}`);
  const xferInvocation = web3.WBR.methods.transferFrom(
    burnOp,
    account,
    tokenId,
  );
  gasEstimate = await xferInvocation.estimateGas({ from: burnOp });
  const signedXferTx = await web3.eth.accounts.signTransaction({
    from: burnOp,
    to: config.eth.WB_address,
    gas: gasEstimate,
    data: xferInvocation.encodeABI(),
  }, config.eth.burn_op_private_key_hex);
  logger.debug(`Start transfer to ${account}`);
  const xferTx = await web3.eth.sendSignedTransaction(
    signedXferTx.rawTransaction,
  );
  logger.info(`Transfer tx is ${xferTx.transactionHash}`);
  receipt = null;
  while (receipt === null) {
    // eslint-disable-next-line no-await-in-loop
    receipt = await web3.eth.getTransactionReceipt(xferTx.transactionHash);
    // eslint-disable-next-line no-await-in-loop
    await new Promise((res) => { setTimeout(res, 100); });
  }
  logger.info('Transfer done !');
  let rows = [];
  while (rows.length !== 1) {
    // eslint-disable-next-line no-await-in-loop
    [rows] = await sql.query(
      `SELECT owner_id FROM burn, collector
       WHERE nft_id=${tokenId} AND collector.id=burn.owner_id
       AND collector.eth_addr=${ethAddr}`,
    );
    // eslint-disable-next-line no-await-in-loop
    await new Promise((res) => { setTimeout(res, 100); });
  }
}

function help() {
  process.stdout.write('node scripts/mintTo.js ethAddr editionId rank');
}

(async (argv) => {
  if (argv.length === 5) {
    await mintTo(argv[2], argv[3], parseInt(argv[4], 10));
  } else {
    help();
  }
  sql.end();
  web3.currentProvider.disconnect();
})(process.argv);
