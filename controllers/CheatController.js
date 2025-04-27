import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import config from '../config.js';
import collectorSvc from '../services/CollectorService.js';
import contractSvc from '../services/ContractService.js';
import Burn from '../models/Burn.js';

async function sendBurn(req, res) {
  try {
    const editionId = req.query.edId ? req.query.edId : 2;
    const contractInfo = await contractSvc.getContractByEdition(editionId);
    const contract = await contractInfo.smartContract();
    const contractMethods = contract.methods;
    const contractAddr = contract.address;
    const burnOp = (await contract.privateKeyToAccount(
      `0x${config.eth.burn_op_private_key_hex}`,
    )).address;
    const account = contract.toChecksumAddress(req.params.wallet);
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
    const mintInvocation = contractMethods.mint(editionId, newRank);
    let gasEstimate = await mintInvocation.estimateGas({ from: burnOp });
    res.write(`Start minting ${editionId}/${newRank}\n`);
    const tx = {
      from: burnOp,
      to: contractAddr,
      gas: gasEstimate,
      gasPrice: await contract.getGasPrice(),
      data: mintInvocation.encodeABI(),
    };
    const signedMintTx = await contract.signTransaction(
      tx,
      `0x${config.eth.burn_op_private_key_hex}`,
    );
    logger.debug(`Start minting ${editionId}/${newRank}`);
    const mintTx = await contract.sendSignedTransaction(
      signedMintTx.rawTransaction,
    );
    res.write(`Minting tx is ${mintTx.transactionHash}\n`);
    let receipt = null;
    while (receipt === null) {
      // eslint-disable-next-line no-await-in-loop
      receipt = await contract.getTransactionReceipt(mintTx.transactionHash);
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
    const signedXferTx = await contract.signTransaction(
      {
        from: burnOp,
        to: contractAddr,
        gas: gasEstimate,
        gasPrice: await contract.getGasPrice(),
        data: xferInvocation.encodeABI(),
      },
      config.eth.burn_op_private_key_hex,
    );
    logger.debug(`Start transfer to ${account}`);
    const xferTx = await contract.sendSignedTransaction(
      signedXferTx.rawTransaction,
    );
    res.write(`Transfer tx is ${xferTx.transactionHash}\n`);
    receipt = null;
    while (receipt === null) {
      // eslint-disable-next-line no-await-in-loop
      receipt = await contract.getTransactionReceipt(xferTx.transactionHash);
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
