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
  const WBaddress = fs.readFileSync(
    path.join(vs, 'wb.addr'),
    { encoding: 'utf-8' },
  );
  await sql.query(
    `UPDATE contract
     SET contract_addr=${WBaddress},
         secondary_sales_addr=0xfe3424C7150CED6800735641eaAd2C36DdcF148D
     WHERE id=1`,
  );
  const PNFTaddress = fs.readFileSync(
    path.join(vs, 'pnft.addr'),
    { encoding: 'utf-8' },
  );
  await sql.query(
    `INSERT INTO contract (id, contract_addr, name, dns, secondary_sales_addr)
     VALUES (2, ${PNFTaddress}, 'Perrotin', 'perrotin.com',
             0xfe3424C7150CED6800735641eaAd2C36DdcF148D)`,
  );
  const ExtERC721address = fs.readFileSync(
    path.join(vs, 'exterc721.addr'),
    { encoding: 'utf-8' },
  );
  await sql.query(
    `INSERT INTO contract (id, contract_addr, name, dns)
     VALUES (3, ${ExtERC721address}, 'CryptoSinges', 'cryptosinges.io')`,
  );
  await sql.query(
    `INSERT INTO contract (id, contract_addr, name, dns)
     VALUES (4, 0x7a8040d44a827aF4D70b6dC51aFb6e8F004b08C1, '99CamerasClub',
             'mp.99cameras.club')`,
  );
  await sql.query(
    `INSERT INTO contract (id, contract_addr, name, dns)
     VALUES (5, 0xf2E987CaA83b2E70dFBcBc88cb2c33024D3C0227, 'Moonspace',
             'mp.moonspace.io')`,
  );
  const wsP = new Web3.providers.WebsocketProvider('ws://localhost:8545');
  const web3 = new Web3(wsP);
  const [cOwner] = await web3.eth.getAccounts();
  const burnOp = web3.eth.accounts.privateKeyToAccount(
    `0x${config.eth.burn_op_private_key_hex}`,
  ).address;
  const contract = [
    new web3.eth.Contract(
      Wallburners.abi,
      web3.utils.toChecksumAddress(WBaddress),
    ),
    new web3.eth.Contract(
      Wallburners.abi,
      web3.utils.toChecksumAddress(PNFTaddress),
    ),
  ];
  for (let i = 0; i < 2; i++) {
    const c = contract[i];
    // eslint-disable-next-line no-await-in-loop
    const BURN_OP_ROLE = await c.methods.BURN_OPERATOR_ROLE().call();
    // eslint-disable-next-line no-await-in-loop
    await c.methods.grantRole(BURN_OP_ROLE, burnOp).send({ from: cOwner });
  }
  logger.info('Contracts initialized.');
  web3.currentProvider.disconnect();
  cnx.end();
})(process.argv);
