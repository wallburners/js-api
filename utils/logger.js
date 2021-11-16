const winston = require('winston');

const logger = winston.createLogger({
  exitOnError: false,
  transports: [new winston.transports.Console({
    level: 'debug',
    handleExceptions: true,
    json: false,
    format: winston.format.combine(
      winston.format.colorize(),
      winston.format.timestamp(),
      winston.format.splat(),
      winston.format.printf(
        (info) => `${info.timestamp} ${info.level}: ${info.message}`
      ),
    ),
  })],
});

module.exports = logger;
