import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';
import TechnicalError from '../utils/TechnicalError.js';

async function registerEmail(entity, id, email, dns) {
  let query;
  const params = [id, email];
  if (entity === 'tag') {
    query = 'INSERT INTO prospect (tag, email, dns) VALUES (?, ?, ?)';
    params.push(dns);
  } else if (entity === 'artwork') {
    query = 'INSERT INTO prospect (artwork_id, email) VALUES (?, ?)';
  } else {
    throw new TechnicalError(`Entity ${entity} does not support prospects`);
  }
  try {
    const [res] = await sql.query(query, params);
    sql.checkInsertNoDupResult(
      res,
      `new prospect ${entity}/${id}/${email}/${dns}`,
    );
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
  return registerEmail('artwork', artworkId, email);
}

async function registerEmailForTag(tag, dns, email) {
  return registerEmail('tag', tag, email, dns);
}

export default { registerEmailForWork, registerEmailForTag };
