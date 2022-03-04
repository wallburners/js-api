import logger from '../utils/logger.js';

import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

async function healthCheck(req, res) {
  try {
    const [rows] = await sql.query('SELECT 1');
    const burnOpRole = await web3.WBR.methods.BURN_OPERATOR_ROLE().call();
    res.send(`Got ${rows.length} rows.
      Burn op role is ${burnOpRole}`);
  } catch (err) {
    logger.error(err);
    logger.error(`Error stack: ${err.stack}`);
    res.status(500).send('Something went very wrong, I feel sick.');
  }
}

export default healthCheck;
