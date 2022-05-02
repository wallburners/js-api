import Web3 from 'web3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import config from '../config.js';
import sql from './db.js';

const thisDirName = path.dirname(fileURLToPath(import.meta.url));
const Wallburners = JSON.parse(fs.readFileSync(path.resolve(
  thisDirName,
  '..',
  'Wallburners.json',
)));

const options = {
  // Enable auto reconnection
  reconnect: {
    auto: true, delay: 5000, maxAttempts: 5, onTimeout: false,
  },
};

const wsP = new Web3.providers.WebsocketProvider(config.eth.provider, options);
const web3 = new Web3(wsP);
web3.PNFT = [];
const [rows] = await sql.query('SELECT id, contract_addr FROM contract');
for (let i = 0; i < rows.length; i++) {
  web3.PNFT[rows[i].id] = new web3.eth.Contract(
    Wallburners.abi,
    web3.utils.toChecksumAddress(rows[i].contract_addr.toString('hex')),
  );
}
web3.end = () => {
  if (web3.currentProvider.connected) {
    web3.currentProvider.disconnect();
  } else {
    // Wait to be connected to disconnect.
    web3.currentProvider.on('connect', () => {
      web3.currentProvider.disconnect();
    });
  }
};

// Clean up if running in test context
if (global.after !== undefined && global.after instanceof Function) {
  after(() => {
    web3.end();
  });
}

export default web3;
