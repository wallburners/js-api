'use strict';

const Web3 = require('web3');
const config = require('../config');

const web3 = new Web3(Web3.givenProvider || config.eth.provider);

module.exports = web3;

// Clean up if running in test context
if (global.after !== undefined && global.after instanceof Function) {
  after(() => {
    web3.currentProvider.disconnect();
  });
}
