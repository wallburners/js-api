import logger from '../utils/logger.js';

import sql from '../utils/db.js';

async function healthCheck(req, res) {
  try {
    const [rows] = await sql.query('SELECT 1');
    res.send(`Got ${rows.length} rows`);
  } catch (err) {
    logger.error(err);
    logger.error(`Error stack: ${err.stack}`);
    res.status(500).send('Something went very wrong, I feel sick.');
  }
}

export default healthCheck;
