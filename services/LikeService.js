import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

async function likeCount(artworkId, collectorId) {
  const [rows] = await sql.query(
    `SELECT COUNT(*) cnt, SUM(liker_id=?) liked
     FROM artwork_like WHERE artwork_id=?`,
    [collectorId, artworkId],
  );
  if (rows.length !== 1) {
    logger.error(`SELECT count on artwork_like returned ${rows.length} lines`);
  }
  if (collectorId === null) {
    return { likecount: rows[0].cnt, userliked: false };
  }
  return { likecount: rows[0].cnt, userliked: (rows[0].liked === '1') };
}

async function like(artworkId, collectorId) {
  try {
    const [res] = await sql.query(
      'INSERT INTO artwork_like (artwork_id, liker_id) VALUES (?, ?)',
      [artworkId, collectorId],
    );
    sql.checkInsertNoDupResult(res, `new like ${artworkId}/${collectorId}`);
  } catch (err) {
    //  Duuplicate entry is fine: like already present : keep it.
    if (err.message.startsWith('Duplicate entry')) {
      logger.warn(`${artworkId} already liked by ${collectorId}`);
    } else if (err.message.match(/foreign key constraint fails.*artwork_id/)) {
      throw new NotFoundError(`No artwork for ${artworkId}`);
    } else {
      throw err;
    }
  }
  const newCount = await likeCount(artworkId, collectorId);
  return newCount;
}

async function unlike(artworkId, collectorId) {
  const [res] = await sql.query(
    'DELETE FROM artwork_like WHERE artwork_id=? AND liker_id=?',
    [artworkId, collectorId],
  );
  logger.debug(`Unlike query result: ${res.changedRows}/${res.affectedRows}`);
  const newCount = await likeCount(artworkId, collectorId);
  return newCount;
}

export default { like, unlike, likeCount };
