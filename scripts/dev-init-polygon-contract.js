import fs from 'fs';
import path from 'path';
import mysql from 'mysql2';
import Web3 from 'web3';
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
    path.join(vs, 'nftbook.addr'),
    { encoding: 'utf-8' },
  );
  await sql.query(
    `INSERT INTO contract (id, contract_addr, name, dns, secondary_sales_addr,
                           endpoint, symbol, invoicer_id, contract_type)
     VALUES (6, ${NFTBookAddress}, 'NFTBook', 'dev.nftbook.be',
             0xfe3424C7150CED6800735641eaAd2C36DdcF148D,
             '${endpoint}', 'MATIC', 1, 'PNFT')`,
  );
  const wsP = new Web3.providers.WebsocketProvider(endpoint);
  const web3 = new Web3(wsP);
  // Second default addr used to deploy test contract.
  const cOwner = web3.eth.accounts.privateKeyToAccount(
    '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d',
  ).address;
  const burnOp = web3.eth.accounts.privateKeyToAccount(
    `0x${config.eth.burn_op_private_key_hex}`,
  ).address;
  const c = new web3.eth.Contract(
    Wallburners.abi,
    web3.utils.toChecksumAddress(NFTBookAddress),
  );
  // eslint-disable-next-line no-await-in-loop
  const BURN_OP_ROLE = await c.methods.BURN_OPERATOR_ROLE().call();
  // eslint-disable-next-line no-await-in-loop
  await c.methods.grantRole(BURN_OP_ROLE, burnOp).send({ from: cOwner });
  logger.info('Polygon contract initialized.');
  web3.currentProvider.disconnect();
  cnx.end();
})(process.argv);
