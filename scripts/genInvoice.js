import logger from '../utils/logger.js';

import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import buySvc from '../services/BuyService.js';

function help() {
  logger.info(
    `Usage: node scripts/regenInvoice.js txType1/tx1 [txType2/tx2...txTypeN/txN]
       where txTypeN are transactions types (or payment_scope), so ethereum
       or square
       where txN are transation hashs without leading 0x.
       The txType1/tx1 can be "new" and all invoice waiting to be generated
       will be.\n`,
  );
  sql.end();
  web3.end();
}

await (async (argv) => {
  if (argv.length < 3) {
    help();
    return;
  }

  if (argv[2] === 'new') {
    await buySvc.pendingInvoices();
  } else {
    for (let i = 2; i < argv.length; i++) {
      const [type, hash] = argv[i].split('/');
      if (/^[0-9a-fA-F]{64}$/.test(hash)) {
        const txHash = `0x${hash}`;
        logger.info(`Generate invoice for ${type}/${txHash}.`);
        try {
          // eslint-disable-next-line no-await-in-loop
          await buySvc.invoice(type, txHash);
          logger.info(`${type}/${txHash} : done.`);
        } catch (err) {
          logger.error(err.stack);
        }
      } else {
        logger.warn(`Ignoring invalid tx: ${type}/${hash}`);
      }
    }
  }
  logger.info('That\'s all folks!');
  sql.end();
  web3.end();
})(process.argv);
