import fs from 'fs';
import path from 'path';
import mysql from 'mysql2';
import { ethers } from 'ethers';
import { fileURLToPath } from 'url';

import logger from '../utils/logger.js';

import config from '../config.js';

// Create a connection to the database
const cnx = mysql.createPool({
  host: config.db.host,
  user: config.db.user,
  password: config.db.password,
  multipleStatements: true,
  database: 'wallburners',
});
const sql = cnx.promise();

const thisDirName = path.dirname(fileURLToPath(import.meta.url));
const Wallburners = JSON.parse(fs.readFileSync(path.resolve(
  thisDirName,
  '..',
  'Wallburners.json',
)));

(async () => {
  const vs = path.join('/var', 'share');
  const endpoint = 'ws://localhost:8546';
  const NFTBookAddress = fs.readFileSync(
    path.join(vs, 'papier3.addr'),
    { encoding: 'utf-8' },
  );
  await sql.query(
    `INSERT INTO contract (id, contract_addr, name, dns, secondary_sales_addr,
                           endpoint, symbol, invoicer_id, contract_type)
     VALUES (6, ${NFTBookAddress}, 'NFTBook', 'dev.papier3.be',
             0xfe3424C7150CED6800735641eaAd2C36DdcF148D,
             '${endpoint}', 'MATIC', 1, 'PNFT')`,
  );
  const provider = new ethers.JsonRpcProvider(endpoint.replace('ws', 'http'));
  // Second default addr used to deploy test contract.
  const cOwner = new ethers.Wallet(
    '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d',
  ).connect(provider);
  const burnOp = new ethers.Wallet(`0x${config.eth.burn_op_private_key_hex}`);
  const burnOpAddr = await burnOp.getAddress();
  const c = new ethers.Contract(
    NFTBookAddress,
    Wallburners.abi,
    provider,
  );
  // eslint-disable-next-line no-await-in-loop
  const BURN_OP_ROLE = await c.BURN_OPERATOR_ROLE();
  // eslint-disable-next-line no-await-in-loop
  const grantTx = await c.connect(cOwner).grantRole(BURN_OP_ROLE, burnOpAddr);
  await grantTx.wait();
  logger.info('Polygon contract initialized.');
  provider.destroy();
  cnx.end();
})(process.argv);
