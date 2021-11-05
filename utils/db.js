'use strict';

const mysql = require('mysql2');
const config = require('../config');

// Create a connection to the database
const connection = mysql.createPool({
  host: config.db.host,
  user: config.db.user,
  password: config.db.password,
  database: config.db.name,
});

module.exports = connection.promise();
