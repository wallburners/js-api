import sql from '../../utils/db.js';

/**
 * @params {string} name of the table to count
 */
async function rowCount(tableName) {
  const [rows] = await sql.query(`SELECT COUNT(*) n FROM ${tableName}`);
  if (rows.length !== 1) {
    throw new Error(`Unable to get count for table ${tableName}`);
  } else {
    return rows[0].n;
  }
}

export default rowCount;
