'use strict';

/**
 *  Low-level technical problem (e.g. cannot connect to DB).
 */
class TechnicalError extends Error {}

module.exports = TechnicalError;
