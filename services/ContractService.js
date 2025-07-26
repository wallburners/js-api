import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';
import { PNFTContract } from '../utils/ethers.js';

class ContractInfo {
  constructor(oneRow) {
    this.id = oneRow.id;
    this.generation = 0;
    this.addr = `0x${oneRow.contract_addr.toString('hex')}`;
    this.name = oneRow.name;
    this.dns = oneRow.dns;
    this.type = oneRow.contract_type;
    this.endpoint = oneRow.endpoint;
    this.symbol = oneRow.symbol;
    this.square = {
      locationId: oneRow.location_id,
      applicationId: oneRow.application_id,
      accessToken: oneRow.access_token,
    };
    if (oneRow.secondary_sales_addr) {
      this.secondarysales = `0x${oneRow.secondary_sales_addr.toString('hex')}`;
    }
    if (oneRow.signed_copy_addr) {
      this.signedcopyaddr = `0x${oneRow.signed_copy_addr.toString('hex')}`;
    }
  }

  /**
   * Lazy getter for smart contract.
   */
  async smartContract() {
    if (this.contract === undefined) {
      logger.info('Creating Smart Contract');
      this.contract = await PNFTContract.create(
        this.endpoint,
        this.addr,
        `${this.id}.${this.generation}`,
      );
      await Promise.all([this.registerTransfer(), this.registerMint()]);
      this.contract.onDisconnect(() => {
        this.contract = undefined;
        this.generation += 1;
        this.smartContract();
      });
    }
    return this.contract;
  }

  async registerTransfer() {
    if (this.contract) {
      if (this.handleTransfer) {
        await this.contract.on('Transfer', async (from, to, tokenId, evt) => {
          logger.debug('Transfer received');
          try {
            await this.handleTransfer(
              this.contract,
              from,
              to,
              tokenId,
              evt.log.transactionHash,
            );
            logger.debug('Transfer processed');
          } catch (err) {
            logger.error('Problem handling transfer.', err);
          }
        });
        logger.info(`Registered Transfer hdlr on contract ${this.id}`);
      } else {
        logger.debug('No Transfer handler to register.');
      }
    } else {
      logger.debug('Waiting for contract to exist to register Transfer hdlr.');
    }
  }

  async registerMint() {
    if (this.contract) {
      if (this.handleMint) {
        await this.contract.on('Mint', async (tokenId, edId, rank, evt) => {
          logger.debug('Mint received!');
          try {
            await this.handleMint(
              this.contract,
              tokenId,
              edId,
              rank,
              evt.log.transactionHash,
            );
            logger.debug('Mint processed');
          } catch (err) {
            logger.error('Problem handling mint.', err);
          }
        });
        logger.info(`Registered Mint listener on contract ${this.id}`);
      } else {
        logger.debug('No Mint handler to register.');
      }
    } else {
      logger.debug('Waiting for contract to exist to register Mint hdlr.');
    }
  }

  async setTransferHandler(callback) {
    this.handleTransfer = callback;
    await this.registerTransfer();
  }

  async setMintHandler(callback) {
    this.handleMint = callback;
    await this.registerMint();
  }
}

let allContracts;
const contractsByAddr = {};
const contractsById = {};
const contractsByDns = {};

async function getAllContracts() {
  if (allContracts === undefined) {
    const query = 'SELECT * FROM contract';
    const [rows] = await sql.query(query);
    allContracts = rows.map((row) => new ContractInfo(row));
    allContracts.forEach((c) => {
      contractsByAddr[`${c.addr.toLowerCase()}`] = c;
      contractsById[c.id] = c;
      contractsByDns[c.dns] = c;
    });
  }
  return allContracts;
}

async function getWBRContract() {
  logger.warn('DEPRECATED. death@3.0.0');
  const contracts = await getAllContracts();
  return contracts.filter((c) => c.id === 1)[0];
}

async function getContractByAddr(addr) {
  await getAllContracts();
  return contractsByAddr[addr.toLowerCase()];
}

async function getContractById(id) {
  await getAllContracts();
  return contractsById[id];
}

async function getContractByDns(dns) {
  await getAllContracts();
  return contractsByDns[dns];
}

async function getContractByArtwork(artworkId) {
  const query = `SELECT contract_id FROM artwork
                 WHERE artwork.id = ?`;
  const [rows] = await sql.query(query, [artworkId]);
  if (rows.length === 0) {
    throw new NotFoundError(`No contract for artwork ${artworkId}`);
  }
  if (rows.length > 1) {
    logger.error(`Too many contracts for artwork ${artworkId})`);
  }
  return getContractById(rows[0].contract_id);
}

async function getContractByEdition(editionId) {
  const query = `SELECT contract_id FROM artwork, edition
                 WHERE artwork.id = edition.artwork_id
                 AND edition.id = ?`;
  const [rows] = await sql.query(query, [editionId]);
  if (rows.length === 0) {
    throw new NotFoundError(`No contract for edition ${editionId}`);
  }
  if (rows.length > 1) {
    logger.error(`Too many contracts for edition ${editionId})`);
  }
  return getContractById(rows[0].contract_id);
}

export default {
  getContractByEdition,
  getContractByArtwork,
  getContractByAddr,
  getContractById,
  getContractByDns,
  getWBRContract,
  getAllContracts,
};
