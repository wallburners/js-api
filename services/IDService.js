import logger from '../utils/logger.js';
import sql from '../utils/db.js';

async function getId(tableName) {
  logger.debug(`Building id for ${tableName}`);
  const [rows] = await sql.query(
    `SELECT IFNULL(MAX(id), 0) + 1 id FROM ${tableName}`,
  );
  // type is BIGINT which does not fit into a Number.
  if (tableName === 'edition') {
    logger.debug('Returning new ID as String');
    return rows[0].id.toString();
  }
  return parseInt(rows[0].id, 10);
}

async function getInvoiceId(invoicerId) {
  logger.debug(`Building invoiceID for invoicer ${invoicerId}`);
  const [rows] = await sql.query(
    `SELECT IFNULL(MAX(invoice_id), 0) + 1 id
     FROM burn_purchase
     WHERE invoicer_id=?`,
    [invoicerId],
  );
  return parseInt(rows[0].id, 10);
}

export default { getId, getInvoiceId };
