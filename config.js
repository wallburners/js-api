import fs from 'fs';

const nodeEnv = process.env.NODE_ENV ? process.env.NODE_ENV : 'dev';
const env = process.env.APP_ENV ? process.env.APP_ENV : nodeEnv;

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

const dev = {
  rootURL: 'http://localhost:8080',
  cors: true,
  mail: {
    host: 'smtp.ethereal.email',
    port: 587,
    secure: false,
    user: 'kzx2so5od23w7drf@ethereal.email',
    password: 'F6YRaPxw9cEgXV7GsG',
    support: 'support@wallburners.art',
  },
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
  checkmail: {
    secret_b64: 'q82is9OcTPIuG4Kvy+OY2ScWp2t6kSUghMPVn3qpvu8=',
  },
  eth: {
    provider: 'ws://localhost:9545',
    WB_address: WBAddress,
    burn_op_private_key_hex: '0x04dd9186899094df72e2fad034ef030bdb6380e953490686fd54ae03f97cb853',
    secondary_sale_account: '0xfe3424C7150CED6800735641eaAd2C36DdcF148D',
  },
  asset: {
    // To get it from file: openssl asn1parse -in wb.priv.key -inform pem -dump
    private_key_hex: 'aed7c8cf7cc6a7bd284aea15513f515ae109fa0d06fee689a469693b918a5d85',
    folder: 'sample-assets',
  },
};

const int = {
  rootURL: 'https://int.wallburners.art',
  cors: true,
  db: {
    host: 'mysql',
    user: 'wb',
    password: 'wb',
    name: 'wallburners',
  },
  mail: {
    host: 'smtp.mail.amazon',
    user: 'xyz',
    password: '1234',
    support: 'support@wallburners.art',
  },
  auth: {
    secret_b64: 'W0H5sl359fIuG4Kvy+OY2ScWp2tUzon8sHj4ZtJs1Ek=',
  },
  xfer: {
    secret_b64: 'fsmis9OcTPthX4uTgflbPHZyloe6kSUghMPVn3qpHQ8=',
  },
  checkmail: {
    secret_b64: 'q82is9OcTPIuG4Kvy+OY2ScWp2t6kSUghMPVn3qpvu8=',
  },
  eth: {
    provider: 'wss://rinkeby.infura.io/ws/v3/ef3b43fd25fd49b2af6eac021cf5f265',
    WB_address: '0x104aEB2137c49ABD70fBed82F614DCF5AeFD6480',
    burn_op_private_key_hex: '0x04dd9186899094df72e2fad034ef030bdb6380e953490686fd54ae03f97cb853',
    secondary_sale_account: '0xfe3424C7150CED6800735641eaAd2C36DdcF148D',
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
  mail: {
    host: process.env.MAIL_HOST ? process.env.MAIL_HOST : 'localhost',
    user: process.env.MAIL_USER ? process.env.MAIL_USER : 'wallburners',
    password: process.env.MAIL_PWD ? process.env.MAIL_PWD : 'use ENV MAIL_PWD',
    support: 'support@wallburners.art',
  },
  auth: {
    secret_b64: process.env.AUTH_SECRET_B64 ? process.env.AUTH_SECRET_B64
      : 'use ENV AUTH_SECRET_B64',
  },
  xfer: {
    secret_b64: process.env.XFER_SECRET_B64 ? process.env.XFER_SECRET_B64
      : 'use ENV XFER_SECRET_B64',
  },
  checkmail: {
    secret_b64: process.env.CHECKMAIL_SECRET_B64
      ? process.env.CHECKMAIL_SECRET_B64
      : 'use ENV CHECKMAIL_SECRET_B64',
  },
  eth: {
    provider: process.env.WEB3_PROVIDER ? process.env.WEB3_PROVIDER
      : 'ws://localhost:8545',
    WB_address: WBAddress,
    burn_op_private_key_hex: process.env.BURN_OP_PRIVATE_KEY
      ? process.env.BURN_OP_PRIVATE_KEY
      : 'use BURN_OP_PRIVATE_KEY',
    secondary_sale_account: '0xfe3424C7150CED6800735641eaAd2C36DdcF148D',
  },
  asset: {
    private_key_hex: process.env.ASSET_PRIV_KEY_HEX
      ? process.env.ASSET_PRIV_KEY_HEX
      : 'use ENV ASSET_PRIV_KEY_HEX',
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
