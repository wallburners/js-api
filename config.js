import fs from 'fs';

const env = process.env.NODE_ENV ? process.env.NODE_ENV : 'dev';

let WBAddress;
if (process.env.WB_ADDRESS) {
  WBAddress = process.env.WB_ADDRESS;
} else {
  // Smart contract address is latest deployed by truffle if available
  try {
    WBAddress = fs.readFileSync('/var/share/wb.addr', 'utf8');
  } catch (err) {
    WBAddress = '0xDEADBEEFCAFEF00DDADCACA0C0FFEEB0A7B1OFAC';
  }
}

let burnOpPrivateKeyHex;
if (process.env.BURN_OP_PRIVATE_KEY) {
  burnOpPrivateKeyHex = process.env.BURN_OP_PRIVATE_KEY;
} else {
  try {
    burnOpPrivateKeyHex = fs.readFileSync('/var/share/burnop.privk', 'utf8');
  } catch (err) {
    burnOpPrivateKeyHex = '0x1f29aec6411dbef3501667d0bb065cf93f5908953bb0e6dd16a0a7dcc6f222eb';
  }
}

const dev = {
  rootURL: 'http://localhost:8080',
  cors: true,
  db: {
    host: 'localhost',
    user: 'wb',
    password: 'wb',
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
    WB_address: WBAddress,
    burn_op_private_key_hex: '0x04dd9186899094df72e2fad034ef030bdb6380e953490686fd54ae03f97cb853',
  },
  asset: {
    // To get it from file: openssl asn1parse -in wb.priv.key -inform pem -dump
    private_key_hex: 'aed7c8cf7cc6a7bd284aea15513f515ae109fa0d06fee689a469693b918a5d85',
    folder: 'sample-assets',
  },
};

const int = {
  rootURL: 'http://int.wallburners.art',
  cors: true,
  db: {
    host: 'mysql',
    user: 'wb',
    password: 'wb',
    name: 'wallburners',
  },
  auth: {
    secret_b64: 'W0H5sl359fIuG4Kvy+OY2ScWp2tUzon8sHj4ZtJs1Ek=',
  },
  xfer: {
    secret_b64: 'fsmis9OcTPthX4uTgflbPHZyloe6kSUghMPVn3qpHQ8=',
  },
  eth: {
    provider: 'wss://rinkeby.infura.io/ws/v3/ef3b43fd25fd49b2af6eac021cf5f265',
    WB_address: '0x104aEB2137c49ABD70fBed82F614DCF5AeFD6480',
    burn_op_private_key_hex: '0x04dd9186899094df72e2fad034ef030bdb6380e953490686fd54ae03f97cb853',
  },
  asset: {
    // To get it from file: openssl asn1parse -in wb.priv.key -inform pem -dump
    private_key_hex: 'aed7c8cf7cc6a7bd284aea15513f515ae109fa0d06fee689a469693b918a5d85',
    folder: 'sample-assets',
    donotencrypt: true,
  },
};

const prod = {
  rootURL: 'https://wallburners.art',
  cors: process.env.CORS ? process.env.CORS : false,
  db: {
    host: process.env.DB_HOST ? process.env.DB_HOST : 'localhost',
    user: process.env.DB_USER ? process.env.DB_USER : 'wallburners',
    password: process.env.DB_PWD ? process.env.DB_PWD : 'use ENV DB_PWD!',
    name: process.env.DB_NAME ? process.env.DB_NAME : 'wallburners',
  },
  auth: {
    secret_b64: process.env.AUTH_SECRET_B64 ? process.env.AUTH_SECRET_B64 : 'W0H5sl359fIuG4Kvy+OY2ScWp2tUzon8sHj4ZtJs1Ek=',
  },
  xfer: {
    secret_b64: process.env.XFER_SECRET_B64 ? process.env.XFER_SECRET_B64 : 'fsmis9OcTPthX4uTgflbPHZyloe6kSUghMPVn3qpHQ8=',
  },
  eth: {
    provider: process.env.WEB3_PROVIDER ? process.env.WEB3_PROVIDER : 'ws://localhost:8545',
    WB_address: WBAddress,
    burn_op_private_key_hex: burnOpPrivateKeyHex,
  },
  asset: {
    private_key_hex: process.env.ASSET_PRIV_KEY_HEX
      ? process.env.ASSET_PRIV_KEY_HEX
      : 'aed7c8cf7cc6a7bd284aea15513f515ae109fa0d06fee689a469693b918a5d85',
    folder: process.env.ASSET_FOLDER ? process.env.ASSET_FOLDER : 'assets',
  },
};

const config = {
  dev,
  prod,
  int,
};

config[env].env = env;

export default config[env];
