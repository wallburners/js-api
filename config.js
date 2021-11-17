const env = process.env.NODE_ENV ? process.env.NODE_ENV : 'dev';
const fs = require('fs');

let WB_address;
if (process.env.WB_address) {
  WB_address = process.env.WB_address;
} else {
  // Smart contract address is latest deployed by truffle if available
  try {
    WB_address = fs.readFileSync('/var/share/wb.addr', 'utf8');
  } catch (err) {
    WB_address = '0xDEADBEEFCAFEF00DDADCACA0C0FFEEB0A7B1OFAC';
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
    WB_address: '0xEF93EB26A7f6A6c1719145667F54AC5737d8ECb8',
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
