import sql from '../utils/db.js';
import TechnicalError from '../utils/TechnicalError.js';

async function getId(tableName) {
  const [rows] = await sql.query(
    `SELECT IFNULL(MAX(id), 0) + 1 id FROM ${tableName}`,
  );
  // type is BIGINT which does not fint into a Number.
  if (tableName === 'edition') {
    return rows[0].id.toString();
  }
  return parseInt(rows[0].id, 10);
}

async function createEdition(createParam) {
  const newId = await getId('edition');
  const [res] = await sql.query(
    `INSERT INTO edition (id, artwork_id, description)
        VALUES (?, ?, ?)`,
    [newId, createParam.artworkId, JSON.stringify(createParam.description)],
  );
  if (res.affectedRows !== 1) {
    throw new TechnicalError(
      `Unable to insert edition ${newId} for ${createParam.artworkId}`,
    );
  }
  return newId;
}

export default { createEdition };
