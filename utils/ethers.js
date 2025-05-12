import {
  Contract as EthersContract,
  computeAddress,
  getBytes,
  hashMessage,
  JsonRpcProvider,
  parseUnits,
  SigningKey,
  solidityPackedKeccak256,
  toUtf8Bytes,
  Wallet,
  WebSocketProvider,
  zeroPadValue,
} from 'ethers';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const thisDirName = path.dirname(fileURLToPath(import.meta.url));
const Wallburners = JSON.parse(fs.readFileSync(path.resolve(
  thisDirName,
  '..',
  'Wallburners.json',
)));

const providers = [];
/* eslint class-methods-use-this:
  ["error", { "exceptMethods":
    ["soliditySha3", "padLeft", "sendTransaction", "sign", "recover", "toWei"]
  }] */

class Contract extends EthersContract {
  constructor(endpoint, abi, contractAddr) {
    let prvdr;
    if (endpoint.startsWith('ws')) {
      prvdr = new WebSocketProvider(endpoint);
    } else if (endpoint.startsWith('http')) {
      prvdr = new JsonRpcProvider(endpoint);
    } else {
      throw new TypeError(`Only http(s) and ws(s) endpoints: ${endpoint}`);
    }
    super(
      contractAddr,
      abi,
      prvdr,
    );
    providers.push(prvdr);
    this.address = contractAddr;
  }

  async getChainId() {
    return (await this.runner.provider.getNetwork()).chainId;
  }

  soliditySha3(...args) {
    return solidityPackedKeccak256(
      [...args].map((x) => x.t),
      [...args].map((x) => x.v),
    );
  }

  padLeft(string, size) {
    return zeroPadValue(string, size / 2);
  }

  async createSigner() {
    return Wallet.createRandom().connect(this.runner.provider);
  }

  async privateKeyToSigner(privKey) {
    const signer = new Wallet(privKey);
    return signer.connect(this.runner.provider);
  }

  async getSigners() {
    return this.runner.provider.listAccounts();
  }

  async getTransactionReceipt(txHash) {
    return this.runner.provider.getTransactionReceipt(txHash);
  }

  allEvents() {
    return this.contract.events.allEvents();
  }

  async getTransaction(txHash) {
    return this.runner.provider.getTransaction(txHash);
  }

  // Send native currency params={from, to, value]
  async sendTransaction(params) {
    return params.from.sendTransaction({ to: params.to, value: params.value });
  }

  async signTransaction(tx, privateKey) {
    return this.w3.eth.accounts.signTransaction(tx, privateKey);
  }

  async sendSignedTransaction(signedTx) {
    return this.w3.eth.sendSignedTransaction(signedTx);
  }

  async sign(message, privateKey) {
    const signer = new Wallet(privateKey);
    const toSign = message.startsWith('0x') ? getBytes(message)
      : toUtf8Bytes(message);
    return { signature: (await signer.signMessage(toSign)) };
  }

  async signWithEOA(message, addrOrSigner) {
    const signer = addrOrSigner.signMessage ? addrOrSigner
      : await this.runner.provider.getSigner(addrOrSigner);
    return signer.signMessage(message);
  }

  recover(challenge, signature) {
    const digest = hashMessage(challenge);
    return computeAddress(SigningKey.recoverPublicKey(digest, signature));
  }

  toWei(value, currency = 'ether') {
    return parseUnits(value, currency);
  }

  async getPastEvents(eventName, options) {
    return this.contract.getPastEvents(eventName, options);
  }
}

class PNFTContract extends Contract {
  constructor(endpoint, contractAddr) {
    super(endpoint, Wallburners.abi, contractAddr);
  }

  getBuyPrice(tx) {
    const txDesc = this.interface.parseTransaction(tx);
    if (txDesc.name !== 'buyAtPrice') {
      return undefined;
    }
    // Params are: tokenId, price, ...
    return txDesc.args[1];
  }
}

function ethersEnd() {
  providers.forEach((p) => {
    if (typeof p.destroy === 'function') {
      //  Does not exist for HtttpProvider
      p.destroy();
    }
  });
}
// Clean up if running in test context
if (global.after !== undefined && global.after instanceof Function) {
  after(() => {
    ethersEnd();
  });
}

export { ethersEnd, Contract, PNFTContract };
