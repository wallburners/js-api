import mysql from 'mysql2';

import config from '../config.js';

// Create a connection to the database
const connection = mysql.createPool({
  host: config.db.host,
  user: config.db.user,
  password: config.db.password,
  database: config.db.name,
});

export default connection.promise();

// Clean up if running in test context
if (global.after !== undefined && global.after instanceof Function) {
  after(() => {
    connection.end();
  });
}
