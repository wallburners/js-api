import logger from './logger.js';

function stringify(o) {
  try {
    return JSON.stringify(
      o,
      (k, v) => (typeof v === 'bigint' ? v.toString() : v),
    );
  } catch (err) {
    logger.error('Problem stringifying.', err);
    return 'Could not stringify';
  }
}

export default stringify;
