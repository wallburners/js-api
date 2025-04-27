import fs from 'fs';
import path from 'path';

import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import { scriptEnd } from '../utils/script.js';

import config from '../config.js';

/**
 * Migration 2.14.0.0 => 2.14.0.1 (new invoices).
 */
(async () => {
  const oldInvoiceFolder = path.join(config.asset.folder, 'invoices');
  const newInvoiceFolder = path.join(oldInvoiceFolder, 'wallburners.art');
  fs.mkdirSync(newInvoiceFolder, { recursive: true });
  const [rows] = await sql.query(
    'SELECT DISTINCT invoice_id FROM burn_purchase WHERE invoice_id IS NOT NULL',
  );
  for (let i = 0; i < rows.length; i++) {
    const { invoice_id: invoiceId } = rows[i];
    const name = `${invoiceId.toString().padStart(7, '0')}.pdf`;
    const srcFileName = path.join(oldInvoiceFolder, name);
    const destFileName = path.join(newInvoiceFolder, name);
    if (fs.existsSync(destFileName)) {
      logger.debug(`${destFileName} already exists. No need to move.`);
    } else {
      logger.debug(`${srcFileName} --move--> ${destFileName}`);
      fs.renameSync(srcFileName, destFileName);
      logger.debug(`${srcFileName} --move--> ${destFileName} : DONE.`);
    }
  }
  scriptEnd();
})(process.argv);
