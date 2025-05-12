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
    const burnOp = await contract.privateKeyToSigner(
      `0x${config.eth.burn_op_private_key_hex}`,
    );
    const destAddr = req.params.wallet;
    let [rows] = await sql.query(
      'SELECT IFNULL(MAX(rank), 0) + 1 rank FROM burn WHERE edition_id=?',
      [editionId],
    );
    const newRank = rows[0].rank;
    res.write(`New burn will have edition ${editionId} and rank ${newRank}\n`);
    [rows] = await sql.query(
      `SELECT id FROM collector WHERE eth_addr=${destAddr}`,
    );
    if (rows.length === 0) {
      res.write(`No collector for account ${destAddr}. Creating it.\n`);
      await collectorSvc.createCollector({
        ethAddr: destAddr,
        name: `Mr ${destAddr}`,
        description: { en: `My name is ${destAddr} and I burn walls.` },
        email: `${destAddr}@wallburners.art`,
        dns: 'wallburners.art',
      });
    }
    res.write(`Start minting ${editionId}/${newRank}\n`);
    const mintTx = await contract.connect(burnOp).mint(editionId, newRank);
    res.write(`Minting tx is ${mintTx.hash}\n`);
    await mintTx.wait();
    res.write('Minting done !\n');
    const tokenId = Burn.toBurnId(editionId, parseInt(newRank, 10));
    res.write(
      `Transfering ${editionId}/${newRank}=${tokenId} to ${destAddr}\n`,
    );
    const xferTx = await contract.connect(burnOp).transferFrom(
      await burnOp.getAddress(),
      destAddr,
      tokenId,
    );
    res.write(`Transfer tx is ${xferTx.hash}\n`);
    await xferTx.wait();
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
