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
  const WBAddress = fs.readFileSync(
    path.join(vs, 'wb.addr'),
    { encoding: 'utf-8' },
  );
  await sql.query(
    `UPDATE contract
     SET contract_addr=${WBAddress},
         secondary_sales_addr=0xfe3424C7150CED6800735641eaAd2C36DdcF148D
     WHERE id=1`,
  );
  const PNFTAddress = fs.readFileSync(
    path.join(vs, 'pnft.addr'),
    { encoding: 'utf-8' },
  );
  await sql.query(
    `INSERT INTO contract (id, contract_addr, name, dns, secondary_sales_addr)
     VALUES (2, ${PNFTAddress}, 'Perrotin', 'perrotin.com',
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
  const provider = new ethers.JsonRpcProvider('http://localhost:8545');
  const [cOwner] = await provider.listAccounts();
  const burnOp = new ethers.Wallet(
    `0x${config.eth.burn_op_private_key_hex}`,
  );
  const burnOpAddr = await burnOp.getAddress();
  const contract = [
    new ethers.Contract(
      WBAddress,
      Wallburners.abi,
      provider,
    ),
    new ethers.Contract(
      PNFTAddress,
      Wallburners.abi,
      provider,
    ),
  ];
  for (let i = 0; i < 2; i++) {
    const c = contract[i];
    // eslint-disable-next-line no-await-in-loop
    const BURN_OP_ROLE = await c.BURN_OPERATOR_ROLE();
    // eslint-disable-next-line no-await-in-loop
    await c.connect(cOwner).grantRole(BURN_OP_ROLE, burnOpAddr);
  }
  logger.info('Contracts initialized.');
  provider.destroy();
  cnx.end();
})(process.argv);
