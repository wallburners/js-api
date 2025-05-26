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
import WebSocket from 'ws';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import logger from './logger.js';

const EXPECTED_PONG_BACK = 15000;
const KEEP_ALIVE_CHECK_INTERVAL = 60 * 1000;
const MAX_RECONNECTION_ATTEMPTS = 5;
const RECONNECTION_DELAY = 5000; // 5 seconds

function sleep(ms) {
  return new Promise((resolve) => { setTimeout(resolve, ms); });
}

class ResilientWebsocketProvider {
  constructor(url, label) {
    this.url = url;
    this.terminate = false;
    this.pingTimeout = null;
    this.keepAliveInterval = null;
    this.ws = null;
    this.provider = null;
    this.isConnected = false;
    this.reconnectionAttempts = 0;
    this.unexpectedCloseCb = undefined;
    this.label = label;
  }

  async connect() {
    return new Promise((resolve) => {
      const startConnection = () => {
        if (this.reconnectionAttempts >= MAX_RECONNECTION_ATTEMPTS) {
          logger.error(
            `Max reconnection attempts (${MAX_RECONNECTION_ATTEMPTS}) to`
            + ` ${this.url} reached for ${this.label}. Stopping reconnection.`,
          );
          this.terminate = true;
          resolve(null);
          return;
        }
        logger.info(
          `Reonnection attempt #${this.reconnectionAttempts} for ${this.label}`,
        );
        this.ws = new WebSocket(this.url);
        this.ws.on('open', async () => {
          this.reconnectionAttempts = 0;
          this.isConnected = true;
          this.setupKeepAlive();
          try {
            const wsp = new WebSocketProvider(() => this.ws);
            while (this.ws?.readyState !== WebSocket.OPEN) {
              logger.debug(`Waiting for websocket ${this.label} to be open`);
              // eslint-disable-next-line no-await-in-loop
              await sleep(1000);
            }
            // eslint-disable-next-line no-underscore-dangle
            wsp._start();
            while (!wsp.ready) {
              logger.debug(`Waiting for websocket ${this.label} to be ready`);
              // eslint-disable-next-line no-await-in-loop
              await sleep(1000);
            }
            this.provider = wsp;
            resolve(this.provider);
          } catch (error) {
            logger.error(
              `Error init WebSocketProvider to ${this.url} for ${this.label}:`,
              error,
            );
            this.cleanupConnection();
            this.reconnectionAttempts += 1;
            setTimeout(startConnection, RECONNECTION_DELAY);
          }
        });

        this.ws.on('close', async () => {
          if (!this.terminate) {
            logger.error(
              `The websocket connection ${this.label} to ${this.url} closed`,
            );
            if (this.unexpectedCloseCb) {
              await this.unexpectedCloseCb();
            }
          }
          const wasConnected = this.isConnected;
          this.isConnected = false;
          this.cleanupConnection();
          if (!this.terminate && !wasConnected) {
            logger.info(`Will try again to connect ${this.label}`);
            this.reconnectionAttempts += 1;
            setTimeout(startConnection, RECONNECTION_DELAY);
          }
        });

        this.ws.on('error', (error) => {
          logger.error(
            `WebSocket to ${this.url} error for ${this.label}:`,
            error,
          );
        });

        this.ws.on('pong', () => {
          if (this.pingTimeout) clearTimeout(this.pingTimeout);
        });
      };

      startConnection();
    });
  }

  setupKeepAlive() {
    this.keepAliveInterval = setInterval(() => {
      if (!this.ws) {
        logger.debug('No websocket, exiting keep alive interval');
        return;
      }

      this.ws.ping();

      this.pingTimeout = setTimeout(() => {
        if (this.ws) this.ws.terminate();
      }, EXPECTED_PONG_BACK);
    }, KEEP_ALIVE_CHECK_INTERVAL);
  }

  cleanupConnection() {
    if (this.keepAliveInterval) clearInterval(this.keepAliveInterval);
    if (this.pingTimeout) clearTimeout(this.pingTimeout);
  }

  onUnexpectedClose(callback) {
    this.unexpectedCloseCb = callback;
  }

  destroy() {
    logger.debug(`Destroying ResilientWebSocketProvider ${this.label}`);
    this.terminate = true;
    this.provider.destroy();
  }
}

async function createResilientProvider(url, label) {
  const resilientProvider = new ResilientWebsocketProvider(url, label);
  try {
    await resilientProvider.connect();
    return resilientProvider;
  } catch (error) {
    logger.error(
      `Failed create ResilientWebsocketProvider ${label} for ${url}:`,
      error,
    );
    return null;
  }
}

const thisDirName = path.dirname(fileURLToPath(import.meta.url));
const Wallburners = JSON.parse(fs.readFileSync(path.resolve(
  thisDirName,
  '..',
  'Wallburners.json',
)));

const providers = [];
async function buildProvider(endpoint, label) {
  let prvdr;
  if (endpoint.startsWith('ws')) {
    prvdr = await createResilientProvider(endpoint, label);
  } else if (endpoint.startsWith('http')) {
    prvdr = new JsonRpcProvider(endpoint);
  } else {
    throw new TypeError(`Only http(s) and ws(s) endpoints: ${endpoint}`);
  }
  providers.push(prvdr);
  return prvdr;
}

/* eslint class-methods-use-this:
  ["error", { "exceptMethods":
    ["soliditySha3", "padLeft", "sendTransaction", "sign", "recover", "toWei"]
  }] */

class Contract extends EthersContract {
  static async create(endpoint, abi, contractAddr) {
    const prvdr = await buildProvider(endpoint);
    return new Contract(contractAddr, abi, prvdr);
  }

  constructor(contractAddr, abi, provider) {
    super(
      contractAddr,
      abi,
      provider,
    );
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
  static async create(endpoint, contractAddr, label = '') {
    const prvdr = await buildProvider(endpoint, label);
    const contract = new PNFTContract(contractAddr, prvdr);
    // Exists only on ResilientProvider
    if (prvdr.onUnexpectedClose) {
      prvdr.onUnexpectedClose(async () => {
        if (contract.disconnectCb) {
          await contract.disconnectCb();
        }
      });
    }
    return contract;
  }

  constructor(contractAddr, provider) {
    super(contractAddr, Wallburners.abi, provider);
  }

  onDisconnect(callback) {
    this.disconnectCb = callback;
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
