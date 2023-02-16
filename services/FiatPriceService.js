import BN from 'bn.js';

import logger from '../utils/logger.js';

let latest = 0;
let rate = 1500;
const options = {
  headers: {
    authorization: 'ApiKey ac411832a6f3146a0f023809b39b347b00216c42ce2b890d80bcd38758e76077',
  },
};

function toEuroCent(weiPrice, myRate) {
  return new BN(weiPrice)
    .imuln(myRate)
    .divRound(new BN('10000000000000000'))
    .toNumber();
}

async function getRate() {
  const now = Date.now();
  if ((now - latest) > 300 * 1000) {
    logger.info(`Refreshing eth/eur rate (${latest} vs. ${now}) was ${rate}`);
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
  return rate;
}

async function getEuroCentPrice(weiPrice, onDate) {
  if (onDate) {
    logger.info(`Getting eth/eur rate on ${onDate}`);
    const ts = Math.floor(onDate.getTime() / 1000);
    const res = await fetch(
      `https://min-api.cryptocompare.com/data/pricehistorical?fsym=ETH&tsyms=EUR&ts=${ts}`,
      options,
    );
    if (res.status !== 200) {
      logger.error(`Refresh failed (${res.status}). Using old rate (${rate})`);
      throw new Error(`No data for eth/eur rate on ${onDate}`);
    }
    const { ETH: { EUR: historicalRate } } = await res.json();
    return toEuroCent(weiPrice, historicalRate);
  }
  const myRate = await getRate();
  return toEuroCent(weiPrice, myRate);
}

export default { getEuroCentPrice, getRate, toEuroCent };
