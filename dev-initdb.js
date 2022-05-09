import fs from 'fs';
import path from 'path';
import mysql from 'mysql2';
import Web3 from 'web3';
import { fileURLToPath } from 'url';

import logger from './utils/logger.js';

import config from './config.js';

// Create a connection to the database
const cnx = mysql.createPool({
  host: config.db.host,
  user: config.db.user,
  password: config.db.password,
  multipleStatements: true,
});
const sql = cnx.promise();

const thisDirName = path.dirname(fileURLToPath(import.meta.url));
const Wallburners = JSON.parse(fs.readFileSync(path.resolve(
  thisDirName,
  'Wallburners.json',
)));

function help() {
  process.stdout.write('node dev-initdb.js');
  cnx.end();
}

(async (argv) => {
  if (argv.length !== 2) {
    help();
    return;
  }
  await sql.query('DROP DATABASE IF EXISTS wallburners');
  const fileList = ['000-create.sql', '001-whitelist.sql',
    '002-pending-owner.sql', '003-admin-users.sql', '004-multi-contract.sql',
    '005-multi-contract-step2.sql',
    'test-data.sql',
  ];
  for (let i = 0; i < fileList.length; i++) {
    const f = fileList[i];
    logger.debug(`Running script ${f}`);
    const query = fs.readFileSync(path.join('sql', f), { encoding: 'utf-8' });
    // eslint-disable-next-line no-await-in-loop
    await sql.query(query);
  }
  const vs = path.join('/var', 'share');
  const WBaddress = fs.readFileSync(
    path.join(vs, 'wb.addr'),
    { encoding: 'utf-8' },
  );
  const PNFTaddress = fs.readFileSync(
    path.join(vs, 'pnft.addr'),
    { encoding: 'utf-8' },
  );
  await sql.query(
    `UPDATE contract
     SET contract_addr=${WBaddress},
         secondary_sales_addr=0xfe3424C7150CED6800735641eaAd2C36DdcF148D
     WHERE id=1`,
  );
  await sql.query(
    `INSERT INTO contract (id, contract_addr, name, dns, secondary_sales_addr)
     VALUES (2, ${PNFTaddress}, 'Perrotin', 'perrotin.com',
             0xfe3424C7150CED6800735641eaAd2C36DdcF148D)`,
  );
  logger.info('DB initialized.');
  const wsP = new Web3.providers.WebsocketProvider(config.eth.provider);
  const web3 = new Web3(wsP);
  const [cOwner] = await web3.eth.getAccounts();
  const burnOp = web3.eth.accounts.privateKeyToAccount(
    config.eth.burn_op_private_key_hex,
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
