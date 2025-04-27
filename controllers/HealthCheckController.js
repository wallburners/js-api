import logger from '../utils/logger.js';

import sql from '../utils/db.js';
import config from '../config.js';

import contractSvc from '../services/ContractService.js';

let failedBefore = true;
async function healthCheck(req, res) {
  try {
    const [rows] = await sql.query('SELECT 1');
    const [contractInfo] = await contractSvc.getAllContracts();
    const contract = await contractInfo.smartContract();
    let burnOpRole;
    if (Math.floor(Math.random() * 50) === 37
      || failedBefore // Force test if we just failed.
      || config.env === 'dev'
    ) {
      burnOpRole = await contract.methods.BURN_OPERATOR_ROLE().call();
    }
    failedBefore = false;
    res.send(`Got ${rows.length} rows.
      Burn op role is ${burnOpRole ?? 'a great job'}`);
  } catch (err) {
    logger.error(err);
    logger.error(`Error stack: ${err.stack}`);
    res.status(500).send('Something went very wrong, I feel sick.');
  }
}

export default healthCheck;
