import Web3 from 'web3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import config from '../config.js';

const thisDirName = path.dirname(fileURLToPath(import.meta.url));
const Wallburners = JSON.parse(fs.readFileSync(path.resolve(
  thisDirName,
  '..',
  'Wallburners.json',
)));

const web3 = new Web3(Web3.givenProvider || config.eth.provider);
web3.WBR = new web3.eth.Contract(Wallburners.abi, config.eth.WB_address);

// Clean up if running in test context
if (global.after !== undefined && global.after instanceof Function) {
  after(() => {
    web3.currentProvider.disconnect();
  });
}

export default web3;
