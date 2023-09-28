import mysql from 'mysql2';
import { AsyncLocalStorage } from 'node:async_hooks';

import logger from './logger.js';
import config from '../config.js';

const asyncLocalCnx = new AsyncLocalStorage();

const db = {};
const basePool = mysql.createPool({
  host: config.db.host,
  user: config.db.user,
  password: config.db.password,
  database: config.db.name,
});
const pool = basePool.promise();

db.runWithCnx = async (fn) => {
  const cnx = await pool.getConnection();
  const res = await asyncLocalCnx.run(cnx, fn);
  cnx.release();
  return res;
};
db.query = async (...args) => {
  const currentCnx = asyncLocalCnx.getStore() ?? pool;
  return currentCnx.query(...args);
};
db.checkInsertNoDupResult = (res, message) => {
  if (res.affectedRows === 0) {
    logger.error(`${message} - NOT inserted : ${JSON.stringify(res)}`);
  } else if (res.affectedRows !== 1) {
    logger.error(
      `${message} - BAD insert result : ${JSON.stringify(res)}. On dup ?`,
    );
  }
};
db.checkInsertDupResult = (res, message) => {
  if (res.affectedRows === 0) {
    logger.error(`${message} - NOT inserted : ${JSON.stringify(res)}`);
  } else if (res.affectedRows === 2) {
    logger.warn(`${message} - DUP applied : ${JSON.stringify(res)}.`);
  } else if (res.affectedRows !== 1) {
    logger.error(
      `${message} - BAD insert ON DUP result : ${JSON.stringify(res)}.`,
    );
  }
};
db.checkUpdateResult = (res, message) => {
  if (res.affectedRows !== 1) {
    logger.error(`${message} - BAD update result : ${JSON.stringify(res)}`);
  } else if (res.changedRows !== 1) {
    logger.warn(
      `${message} - update result unexpected : ${JSON.stringify(res)}.`,
    );
  }
};
db.checkDelete = (res, message) => {
  if (res.affectedRows === 0) {
    logger.warn(`${message} - no row deleted : ${JSON.stringify(res)}`);
  } else {
    logger.debug(
      `${message} - deleted ${res.affectedRows} rows.`,
    );
  }
};
db.end = () => {
  pool.end();
};

export default db;

// Clean up if running in test context
if (global.after !== undefined && global.after instanceof Function) {
  after(() => {
    pool.end();
  });
}
