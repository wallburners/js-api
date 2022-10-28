import BN from 'bn.js';

import logger from '../utils/logger.js';

let latest = 0;
let rate = 1500;
async function getEuroCentPrice(weiPrice) {
  const now = Date.now();
  if ((now - latest) > 300) {
    logger.info(`Refreshing eth/eur rate (${latest} vs. ${now}) - was ${rate}`);
    const options = {
      headers: {
        authorization: 'ApiKey ac411832a6f3146a0f023809b39b347b00216c42ce2b890d80bcd38758e76077',
      },
    };
    const res = await fetch(
      'https://min-api.cryptocompare.com/data/price?fsym=ETH&tsyms=EUR',
      options,
    );
    if (res.status !== 200) {
      logger.warn(`Refresh failed (${res.status}). Using old rate (${rate})`);
    } else {
      try {
        ({ EUR: rate } = await res.json());
        logger.info(`New eth/eur rate is ${rate}`);
        latest = now;
      } catch (err) {
        logger.warn(`Refresh pb: ${err.message}. Using old rate (${rate})`);
      }
    }
  }
  return new BN(weiPrice)
    .imuln(rate)
    .divRound(new BN('10000000000000000'))
    .toNumber();
}

export default { getEuroCentPrice };
