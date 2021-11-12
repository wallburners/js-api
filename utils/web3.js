'use strict';

const Web3 = require('web3');

const Wallburners = require('../Wallburners.json');

const config = require('../config');

const web3 = new Web3(Web3.givenProvider || config.eth.provider);
web3.WBR = new web3.eth.Contract(Wallburners.abi, config.eth.WB_address);

module.exports = web3;

// Clean up if running in test context
if (global.after !== undefined && global.after instanceof Function) {
  after(() => {
    web3.currentProvider.disconnect();
  });
}
