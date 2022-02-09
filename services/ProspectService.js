import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';
import TechnicalError from '../utils/TechnicalError.js';

async function registerEmail(field, id, email) {
  if (!['tag', 'artwork_id'].includes(field)) {
    throw new TechnicalError(`Entity ${field} does not support prospects`);
  }
  try {
    const [res] = await sql.query(
      `INSERT INTO prospect (${field}, email) VALUES (?, ?)`,
      [id, email],
    );
    sql.checkInsertNoDupResult(res, `new prospect ${id}/${email}`);
  } catch (err) {
    //  Duuplicate entry is fine. Already present : keep it.
    if (err.message.startsWith('Duplicate entry')) {
      logger.warn(`${email} already registered for ${id}`);
    } else if (err.message.match(/foreign key constraint fails.*artwork_id/)) {
      throw new NotFoundError(`No artwork for ${id}`);
    } else if (err.message.match(/foreign key constraint fails.*tag/)) {
      throw new NotFoundError(`No tag for ${id}`);
    } else {
      throw err;
    }
  }
  return email;
}

async function registerEmailForWork(artworkId, email) {
  return registerEmail('artwork_id', artworkId, email);
}

async function registerEmailForTag(tag, email) {
  return registerEmail('tag', tag, email);
}

export default { registerEmailForWork, registerEmailForTag };
