const env = process.env.NODE_ENV ? process.env.NODE_ENV : 'dev';
const fs = require('fs');

let WB_address;
if (process.env.WB_ADDRESS) {
  WB_address = process.env.WB_ADDRESS;
} else {
  // Smart contract address is latest deployed by truffle if available
  try {
    WB_address = fs.readFileSync('/var/share/wb.addr', 'utf8');
  } catch (err) {
    WB_address = '0xDEADBEEFCAFEF00DDADCACA0C0FFEEB0A7B1OFAC';
  }
}

let burn_op_private_key_hex;
if (process.env.BURN_OP_PRIVATE_KEY) {
  burn_op_private_key_hex = process.env.BURN_OP_PRIVATE_KEY;
} else {
  try {
    burn_op_private_key_hex = fs.readFileSync('/var/share/burnop.privk', 'utf8');
  } catch (err) {
    burn_op_private_key_hex = '0x1f29aec6411dbef3501667d0bb065cf93f5908953bb0e6dd16a0a7dcc6f222eb';
  }
}

const dev = {
  rootURL: 'http://localhost:8080',
  db: {
    host: 'mysql',
    user: 'root',
    password: '',
    name: 'wallburners',
  },
  auth: {
    secret_b64: 'W0H5sl359fIuG4Kvy+OY2ScWp2tUzon8sHj4ZtJs1Ek=',
  },
  xfer: {
    secret_b64: 'fsmis9OcTPthX4uTgflbPHZyloe6kSUghMPVn3qpHQ8=',
  },
  eth: {
    provider: 'ws://localhost:9545',
    WB_address: WB_address,
    burn_op_private_key_hex: '0x1f29aec6411dbef3501667d0bb065cf93f5908953bb0e6dd16a0a7dcc6f222eb',
  },
  asset: {
    // To get it from file: openssl asn1parse -in wb.priv.key -inform pem -dump
    private_key_hex: 'aed7c8cf7cc6a7bd284aea15513f515a' +
        'e109fa0d06fee689a469693b918a5d85',
    folder: 'sample-assets',
  },
};

const prod = {
  rootURL: 'https://wallburners.art',
  db: {
    host: process.env.DB_HOST ? process.env.DB_HOST : 'localhost',
    user: process.env.DB_USER ? process.env.DB_USER : 'wallburners',
    password: process.env.DB_PWD ? process.env.DB_PWD : 'use ENV DB_PWD!',
    name: process.env.DB_NAME ? process.env.DB_NAME : 'wallburners',
  },
  auth: {
    secret_b64: process.env.AUTH_SECRET_B64 ? process.env.AUTH_SECRET_B64 :
        'W0H5sl359fIuG4Kvy+OY2ScWp2tUzon8sHj4ZtJs1Ek=',
  },
  xfer: {
    secret_b64: process.env.XFER_SECRET_B64 ? process.env.XFER_SECRET_B64 :
        'fsmis9OcTPthX4uTgflbPHZyloe6kSUghMPVn3qpHQ8=',
  },
  eth: {
    provider: process.env.WEB3_PROVIDER ? process.env.WEB3_PROVIDER :
        'ws://localhost:8545',
    WB_address: WB_address,
    burn_op_private_key_hex: burn_op_private_key_hex,
  },
  asset: {
    private_key_hex: process.env.ASSET_PRIV_KEY_HEX ?
	process.env.ASSET_PRIV_KEY_HEX :
        'aed7c8cf7cc6a7bd284aea15513f515a' +
        'e109fa0d06fee689a469693b918a5d85',
    folder: process.env.ASSET_FOLDER ? process.env.ASSET_FOLDER : 'assets',
  },
};

const config = {
  dev,
  prod,
};

module.exports = config[env];
