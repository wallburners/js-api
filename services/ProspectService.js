import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

async function registerEmailForWork(artworkId, email) {
  try {
    const [res] = await sql.query(
      'INSERT INTO prospect (artwork_id, email) VALUES (?, ?)',
      [artworkId, email],
    );
    logger.debug(`Create prospect res: ${res.changedRows}/${res.affectedRows}`);
  } catch (err) {
    //  Duuplicate entry is fine. Already present : keep it.
    if (err.message.startsWith('Duplicate entry')) {
      logger.warn(`${email} already registered for ${artworkId}`);
    } else if (err.message.match(/foreign key constraint fails.*artwork_id/)) {
      throw new NotFoundError(`No artwork for ${artworkId}`);
    } else {
      throw err;
    }
  }
  return email;
}

export default { registerEmailForWork };
