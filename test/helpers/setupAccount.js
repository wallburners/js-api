import sql from '../../utils/db.js';

/**
 * @params {string} eth address of the wallet (starts with 0x).
 */
async function ensureWalletCollector(eth) {
  let [rows] = await sql.query(
    `SELECT id FROM collector WHERE eth_addr=${eth}`,
  );
  if (rows.length === 0) {
    // Let's create one
    [rows] = await sql.query('SELECT IFNULL(MAX(id), 0) + 1 id FROM collector');
    const newId = rows[0].id;
    const [r] = await sql.query(
      'INSERT INTO collector (id, eth_addr, name, description, email)'
      + ` VALUES (?, ${eth}, ?, ?, ?)`,
      [newId, `I am ${eth}`, '{"en":"No bio !"}',
        `anon${newId}@wallburners.art`],
    );
    if (r.affectedRows !== 1) {
      throw new Error(`Unable to insert collector for ${eth}`);
    }
    return newId;
  }
  return rows[0].id;
}

export default ensureWalletCollector;
