import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

class ContractInfo {
  constructor(oneRow) {
    this.id = oneRow.id;
    this.addr = `0x${oneRow.contract_addr.toString('hex')}`;
    this.name = oneRow.name;
    this.dns = oneRow.dns;
    this.type = oneRow.contract_type;
    if (oneRow.secondary_sales_addr) {
      this.secondarysales = `0x${oneRow.secondary_sales_addr.toString('hex')}`;
    }
    if (oneRow.signed_copy_addr) {
      this.signedcopyaddr = `0x${oneRow.signed_copy_addr.toString('hex')}`;
    }
  }
}

async function getContractByArtwork(artworkId) {
  const query = `SELECT * FROM contract, artwork
                 WHERE artwork.contract_id = contract.id
                 AND artwork.id = ?`;
  const [rows] = await sql.query(query, [artworkId]);
  if (rows.length === 0) {
    throw new NotFoundError(`No contract for artwork ${artworkId}`);
  }
  if (rows.length > 1) {
    logger.error(`Too many contracts for artwork ${artworkId})`);
  }
  return new ContractInfo(rows[0]);
}

async function getContractByEdition(editionId) {
  const query = `SELECT * FROM contract, artwork, edition
                 WHERE artwork.contract_id = contract.id
                 AND artwork.id = edition.artwork_id
                 AND edition.id = ?`;
  const [rows] = await sql.query(query, [editionId]);
  if (rows.length === 0) {
    throw new NotFoundError(`No contract for edition ${editionId}`);
  }
  if (rows.length > 1) {
    logger.error(`Too many contracts for edition ${editionId})`);
  }
  return new ContractInfo(rows[0]);
}

let allContracts;
let contractsByAddr;
let contractsById;

async function getAllContracts() {
  if (allContracts === undefined) {
    contractsByAddr = {};
    const query = 'SELECT * FROM contract';
    const [rows] = await sql.query(query);
    allContracts = rows.map((row) => new ContractInfo(row));
    contractsByAddr = allContracts.reduce(
      (previous, current) => {
        previous[`${current.addr.toLowerCase()}`] = current;
        return previous;
      },
      {},
    );
    contractsById = allContracts.reduce(
      (previous, current) => {
        previous[`${current.id}`] = current;
        return previous;
      },
      {},
    );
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

export default {
  getContractByEdition,
  getContractByArtwork,
  getContractByAddr,
  getContractById,
  getWBRContract,
  getAllContracts,
};
