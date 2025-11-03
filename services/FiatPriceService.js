import logger from '../utils/logger.js';
import { toEuroCent, toDualPrice } from '../utils/currency.js';

const cachedRates = {
  ETH: { latest: 0, rate: 1500 },
  POL: { latest: 0, rate: 0.22 },
};
const options = {
  headers: {
    authorization: 'ApiKey ac411832a6f3146a0f023809b39b347b00216c42ce2b890d80bcd38758e76077',
  },
};

async function getRate(symbol) {
  const { latest } = cachedRates[symbol];
  let { rate } = cachedRates[symbol];
  const now = Date.now();
  if ((now - latest) > 300 * 1000) {
    logger.info(
      `Refreshing ${symbol}/eur rate (${latest} vs. ${now}) was ${rate}`,
    );
    try {
      const res = await fetch(
        `https://min-api.cryptocompare.com/data/price?fsym=${symbol}&tsyms=EUR`,
        options,
      );
      if (res.status !== 200) {
        logger.warn(`Refresh failed (${res.status}). Using old rate (${rate})`);
      } else {
        ({ EUR: rate } = await res.json());
        logger.info(`New ${symbol}/eur rate is ${rate}`);
        cachedRates[symbol].latest = now;
        cachedRates[symbol].rate = rate;
      }
    } catch (err) {
      logger.warn(`Refresh pb: ${err.message}. Using old rate (${rate})`);
    }
  }
  return rate;
}

async function getEuroCentPrice(weiPrice, symbol, onDate) {
  if (onDate) {
    logger.info(`Getting ${symbol}/eur rate on ${onDate}`);
    const ts = Math.floor(onDate.getTime() / 1000);
    const res = await fetch(
      `https://min-api.cryptocompare.com/data/pricehistorical?fsym=${symbol}&tsyms=EUR&ts=${ts}`,
      options,
    );
    if (res.status !== 200) {
      throw new Error(
        `No data for ${symbol}/eur rate on ${onDate} - status ${res.status}`,
      );
    }
    const data = await res.json();
    const { EUR: historicalRate } = data[symbol];
    return toEuroCent(weiPrice, historicalRate);
  }
  const myRate = await getRate(symbol);
  return toEuroCent(weiPrice, myRate);
}

async function getDualPrice(weiPrice, symbol, eurCentPrice) {
  const rate = await getRate(symbol);
  return toDualPrice(weiPrice, eurCentPrice, rate);
}

export default {
  getEuroCentPrice,
  getRate,
  getDualPrice,
  toEuroCent,
};
