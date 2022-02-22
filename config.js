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
  app: {
    secret_b64: 'VTJeanTPdahsavSezH9FpMhcyKZxXM2xaUlcL0EbhK4=',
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
    private_key_hex: '02de31e7af4943c8ff56c9b5af18db05d789a1a1e9d3b60b9b0d884ce2c0628a',
    folder: 'sample-assets',
  },
};

const int = {
  rootURL: 'https://int.wallburners.art',
  cors: process.env.CORS ? process.env.CORS : true,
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
  app: {
    secret_b64: 'VTJeaGTPdahsavSezH9FpMhcyKZxXM2xaUlcL0EbhK4=',
  },
  xfer: {
    secret_b64: 'fsmis9OcTPthX4uTgflbPHZyloe6kSUghMPVn3qpHQ8=',
    validity_ms: 30 * 24 * 3600 * 1000,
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
    private_key_hex: '02de31e7af4943c8ff56c9b5af18db05d789a1a1e9d3b60b9b0d884ce2c0628a',
    folder: 'sample-assets',
  },
};

const prod = {
  rootURL: process.env.ROOT_URL
    ? process.env.ROOT_URL : 'https://wallburners.art',
  db: {
    host: process.env.DB_HOST ? process.env.DB_HOST : 'mysql',
    user: process.env.DB_USER ? process.env.DB_USER : 'wb',
    password: process.env.DB_PWD ? process.env.DB_PWD : 'use ENV DB_PWD!',
    name: process.env.DB_NAME ? process.env.DB_NAME : 'wallburners',
  },
  mail: {
    host: process.env.MAIL_HOST ? process.env.MAIL_HOST
      : 'smtp-relay.gmail.com',
    user: process.env.MAIL_USER ? process.env.MAIL_USER : '',
    password: process.env.MAIL_PWD ? process.env.MAIL_PWD : 'use ENV MAIL_PWD',
    support: process.env.MAIL_SUPPORT ? process.env.MAIL_SUPPORT
      : 'support@wallburners.art',
  },
  auth: {
    secret_b64: process.env.AUTH_SECRET_B64 ? process.env.AUTH_SECRET_B64
      : 'use ENV AUTH_SECRET_B64',
  },
  xfer: {
    secret_b64: process.env.XFER_SECRET_B64 ? process.env.XFER_SECRET_B64
      : 'use ENV XFER_SECRET_B64',
  },
  app: {
    secret_b64: process.env.APP_SECRET_B64 ? process.env.APP_SECRET_B64
      : 'use ENV APP_SECRET_B64',
  },
  checkmail: {
    secret_b64: process.env.CHECKMAIL_SECRET_B64
      ? process.env.CHECKMAIL_SECRET_B64
      : 'use ENV CHECKMAIL_SECRET_B64',
  },
  eth: {
    provider: process.env.WEB3_PROVIDER ? process.env.WEB3_PROVIDER
      : 'wss://mainnet.infura.io/ws/v3/f5987a8cc31f4cbf85109774f163904d',
    WB_address: WBAddress,
    burn_op_private_key_hex: process.env.BURN_OP_PRIV_KEY_HEX
      ? process.env.BURN_OP_PRIVKEY_HEX
      : 'use ENV BURN_OP_PRIV_KEY_HEX',
    secondary_sale_account: process.env.SECONDARY_SALE_ACCOUNT
      ? process.env.SECONDARY_SALE_ACCOUNT
      : 'use ENV SECONDARY_SALE_ACCOUNT',
  },
  asset: {
    private_key_hex: process.env.ASSET_PRIV_KEY_HEX
      ? process.env.ASSET_PRIV_KEY_HEX
      : 'use ENV ASSET_PRIV_KEY_HEX',
    folder: process.env.ASSET_FOLDER ? process.env.ASSET_FOLDER : '/assets',
  },
};

const config = {
  dev,
  prod,
  int,
};

config[env].env = env;

export default config[env];
