import Web3 from 'web3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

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

const connections = [];
class Contract {
  constructor(endpoint, abi, contractAddr) {
    this.w3 = new Web3(endpoint, options);
    this.contract = new this.w3.eth.Contract(
      abi,
      Web3.utils.toChecksumAddress(contractAddr.toString('hex')),
    );
    connections.push(this.contract);
  }

  async getChainId() {
    return this.w3.eth.getChainId();
  }

  soliditySha3(...args) {
    return this.w3.utils.soliditySha3(...args);
  }

  toChecksumAddress(account) {
    return this.w3.utils.toChecksumAddress(account);
  }

  toNumber(value) {
    return this.w3.utils.toNumber(value);
  }

  padLeft(string, size) {
    return this.w3.utils.padLeft(string, size);
  }

  async createAccount() {
    return this.w3.eth.accounts.create();
  }

  async privateKeyToAccount(privKey) {
    return this.w3.eth.accounts.privateKeyToAccount(privKey);
  }

  async getAccounts() {
    return this.w3.eth.getAccounts();
  }

  get methods() {
    return this.contract.methods;
  }

  async getTransactionReceipt(txHash) {
    return this.w3.eth.getTransactionReceipt(txHash);
  }

  safeDisconnect() {
    this.contract.provider.safeDisconnect();
  }

  async getGasPrice() {
    return this.w3.eth.getGasPrice();
  }

  get address() {
    return this.contract.options.address;
  }

  allEvents() {
    return this.contract.events.allEvents();
  }

  async getTransaction(txHash) {
    return this.w3.eth.getTransaction(txHash);
  }

  // Send native currency params={from, to, value]
  async sendTransaction(params) {
    return this.w3.eth.sendTransaction(params);
  }

  async signTransaction(tx, privateKey) {
    return this.w3.eth.accounts.signTransaction(tx, privateKey);
  }

  async sendSignedTransaction(signedTx) {
    return this.w3.eth.sendSignedTransaction(signedTx);
  }

  async sign(message, privateKey) {
    return this.w3.eth.accounts.sign(message, privateKey);
  }

  async signWithEOA(message, addr) {
    return this.w3.eth.sign(this.w3.utils.utf8ToHex(message), addr);
  }

  recover(challenge, signature) {
    return this.w3.eth.accounts.recover(challenge, signature);
  }

  toWei(value, currency = 'ether') {
    return this.w3.utils.toWei(value, currency);
  }

  async getPastEvents(eventName, opts) {
    return this.contract.getPastEvents(eventName, opts);
  }
}

class PNFTContract extends Contract {
  constructor(endpoint, contractAddr) {
    super(endpoint, Wallburners.abi, contractAddr);
    this.BUY_AT_PRICE = this.contract.options.jsonInterface.find(
      (x) => x.name === 'buyAtPrice',
    );
  }

  getBuyPrice(txInput) {
    if (!txInput.startsWith(this.BUY_AT_PRICE.signature)) {
      return undefined;
    }
    const { price } = this.w3.eth.abi.decodeParameters(
      this.BUY_AT_PRICE.inputs,
      txInput.slice(this.BUY_AT_PRICE.signature.length),
    );
    return price;
  }
}

function web3End() {
  connections.forEach((c) => {
    if (typeof c.provider.safeDisconnect === 'function') {
      //  Does not exist for HtttpProvider
      c.provider.safeDisconnect();
    }
  });
}
// Clean up if running in test context
if (global.after !== undefined && global.after instanceof Function) {
  after(() => {
    web3End();
  });
}

export { web3End, Contract, PNFTContract };
