import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';
import { PNFTContract } from '../utils/ethers.js';

class ContractInfo {
  constructor(oneRow) {
    this.id = oneRow.id;
    this.addr = `0x${oneRow.contract_addr.toString('hex')}`;
    this.name = oneRow.name;
    this.dns = oneRow.dns;
    this.type = oneRow.contract_type;
    this.endpoint = oneRow.endpoint;
    this.symbol = oneRow.symbol;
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
      this.contract = await PNFTContract.create(this.endpoint, this.addr);
    }
    return this.contract;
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
