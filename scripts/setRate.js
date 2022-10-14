import logger from '../utils/logger.js';

import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import buySvc from '../services/BuyService.js';

function help() {
  process.stdout.write(
    `node scripts/setRate.js eth_price_in_euro tx1 [tx2...txN]
       where tx are transactions hashs without leading 0x. Find them with:
       SELECT HEX(transaction_hash) FROM burn_purchase WHERE...\n`,
  );
  sql.end();
  web3.end();
}

(async (argv) => {
  if (argv.length < 4) {
    help();
    return;
  }
  const rate = parseFloat(argv[2]);
  if (Number.isNaN(rate) || rate < 1000 || rate > 10000) {
    process.stdout.write(`Invalid rate: ${argv[2]}`);
    sql.end();
    web3.end();
    return;
  }
  for (let i = 3; i < argv.length; i++) {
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
