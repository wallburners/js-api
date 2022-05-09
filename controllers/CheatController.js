import logger from '../utils/logger.js';
import web3 from '../utils/web3.js';
import sql from '../utils/db.js';
import config from '../config.js';
import collectorSvc from '../services/CollectorService.js';
import editionSvc from '../services/EditionService.js';
import Burn from '../models/Burn.js';

async function sendBurn(req, res) {
  try {
    const editionId = req.query.edId ? req.query.edId : 2;
    const burnOp = web3.eth.accounts.privateKeyToAccount(
      config.eth.burn_op_private_key_hex,
    ).address;
    const account = web3.utils.toChecksumAddress(req.params.wallet);
    let [rows] = await sql.query(
      'SELECT IFNULL(MAX(rank), 0) + 1 rank FROM burn WHERE edition_id=?',
      [editionId],
    );
    const newRank = rows[0].rank;
    res.write(`New burn will have edition ${editionId} and rank ${newRank}\n`);
    [rows] = await sql.query(
      `SELECT id FROM collector WHERE eth_addr=${account}`,
    );
    if (rows.length === 0) {
      res.write(`No collector for account ${account}. Creating it.\n`);
      await collectorSvc.createCollector({
        ethAddr: account,
        name: `Mr ${account}`,
        description: { en: `My name is ${account} and I burn walls.` },
        email: `${account}@wallburners.art`,
        dns: 'wallburners.art',
      });
    }
    const contractId = await editionSvc.getContractIdForEdition(editionId);
    const contractMethods = web3.PNFT[contractId].methods;
    const contractAddr = web3.PNFT[contractId].options.address;
    const mintInvocation = contractMethods.mint(editionId, newRank);
    let gasEstimate = await mintInvocation.estimateGas({ from: burnOp });
    res.write(`Start minting ${editionId}/${newRank}\n`);
    const tx = {
      from: burnOp,
      to: contractAddr,
      gas: gasEstimate,
      data: mintInvocation.encodeABI(),
    };
    const signedMintTx = await web3.eth.accounts.signTransaction(
      tx,
      config.eth.burn_op_private_key_hex,
    );
    logger.debug(`Start minting ${editionId}/${newRank}`);
    const mintTx = await web3.eth.sendSignedTransaction(
      signedMintTx.rawTransaction,
    );
    res.write(`Minting tx is ${mintTx.transactionHash}\n`);
    let receipt = null;
    while (receipt === null) {
      // eslint-disable-next-line no-await-in-loop
      receipt = await web3.eth.getTransactionReceipt(mintTx.transactionHash);
    }
    res.write('Minting done !\n');
    const tokenId = Burn.toBurnId(editionId, parseInt(newRank, 10));
    res.write(`Transfering ${editionId}/${newRank}=${tokenId} to ${account}\n`);
    const xferInvocation = contractMethods.transferFrom(
      burnOp,
      account,
      tokenId,
    );
    gasEstimate = await xferInvocation.estimateGas({ from: burnOp });
    const signedXferTx = await web3.eth.accounts.signTransaction({
      from: burnOp,
      to: contractAddr,
      gas: gasEstimate,
      data: xferInvocation.encodeABI(),
    }, config.eth.burn_op_private_key_hex);
    logger.debug(`Start transfer to ${account}`);
    const xferTx = await web3.eth.sendSignedTransaction(
      signedXferTx.rawTransaction,
    );
    res.write(`Transfer tx is ${xferTx.transactionHash}\n`);
    receipt = null;
    while (receipt === null) {
      // eslint-disable-next-line no-await-in-loop
      receipt = await web3.eth.getTransactionReceipt(xferTx.transactionHash);
    }
    res.write('Transfer done !\n');
  } catch (err) {
    logger.error(err);
    logger.error(`Error stack: ${err.stack}`);
    res.write(`${err.message}\n`);
  }
  res.write('Done. See you soon.\n');
  res.end();
}

export default sendBurn;
