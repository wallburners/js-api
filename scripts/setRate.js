import logger from '../utils/logger.js';

import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import buySvc from '../services/BuyService.js';

function help() {
  logger.info(
    `Usage: node scripts/setRate.js [eth_price_in_euro] tx1 [tx2...txN]
       where tx are transactions hashs without leading 0x. Find them with:
       SELECT HEX(transaction_hash) FROM burn_purchase WHERE...\n`,
  );
  sql.end();
  web3.end();
}

await (async (argv) => {
  if (argv.length < 3) {
    help();
    return;
  }

  let rate = parseFloat(argv[2]);
  let txStart = 3;
  if (Number.isNaN(rate) || rate < 1000 || rate > 10000) {
    if (/^[0-9a-fA-F]{64}$/.test(argv[2])) {
      rate = undefined;
      txStart = 2;
    } else {
      logger.warn(`${argv[2]} looks neither like a rate, nor like a txHash`);
      help();
      return;
    }
  }
  for (let i = txStart; i < argv.length; i++) {
    if (/^[0-9a-fA-F]{64}$/.test(argv[i])) {
      const txHash = `0x${argv[i]}`;
      logger.info(`Setting rate ${rate} for ${txHash}.`);
      // eslint-disable-next-line no-await-in-loop
      await buySvc.setETHPurchaseEuroPrice(txHash, rate);
      logger.info(`${txHash} : done.`);
    } else {
      logger.warn(`Ignoring invalid tx: ${argv[i]}`);
    }
  }
  logger.info('That\'s all folks!');
  sql.end();
  web3.end();
})(process.argv);
