const nodeEnv = process.env.NODE_ENV ?? 'dev';
const env = process.env.APP_ENV ?? nodeEnv;

const dev = {
  rootURL: 'http://localhost:8080',
  cors: true,
  mail: {
    host: 'not-used-in-dev-smtp.ethereal.email',
    port: 587,
    secure: false,
    user: 'tom.damore@ethereal.email',
    password: 'GpvChwvmGvUPeHEdvJ',
  },
  db: {
    host: 'localhost',
    user: 'wb',
    password: 'wb',
    name: 'wallburners',
  },
  play_integrity_account_file: 'sample-config/play-integrity-test.json',
  attach_wallet: {
    secret_b64: 'Fux/oL0CSo1LfWJk+cJ53jcbz7PD0k5PQcnZGhYIFhw=',
  },
  lost_password: {
    secret_b64: 'uuoXvMAltW62idHsCJbCEg1/6p3wMJX5viNSP91Ccjw=',
  },
  auth: {
    secret_b64: 'W0H5sl359fIuG4Kvy+OY2ScWp2tUzon8sHj4ZtJs1Ek=',
  },
  xfer: {
    secret_b64: 'fsmis9OcTPthX4uTgflbPHZyloe6kSUghMPVn3qpHQ8=',
  },
  payment: {
    secret_b64: 'V4y6JexZAsvXwwU05xs1vr8I+JKrFlmVx1BTfqasyc8=',
    square: {
      locationId: 'LNCZ2XZHZA8P3',
      applicationId: 'sandbox-sq0idb-7fbsISIRXEZ84_cEOiBXzg',
      accessToken: 'EAAAEP7kpJC93IVFV0AZQ4jm2jQfL-YMrjuFs7uEdzNaPs2tgTmGfMy72StVss2o',
    },
  },
  app: {
    secret_b64: 'VTJeanTPdahsavSezH9FpMhcyKZxXM2xaUlcL0EbhK4=',
  },
  checkmail: {
    secret_b64: 'q82is9OcTPIuG4Kvy+OY2ScWp2t6kSUghMPVn3qpvu8=',
  },
  eth: {
    provider: 'http://localhost:8545',
    burn_op_private_key_hex: '04dd9186899094df72e2fad034ef030bdb6380e953490686fd54ae03f97cb853',
  },
  asset: {
    private_key_hex: '02de31e7af4943c8ff56c9b5af18db05d789a1a1e9d3b60b9b0d884ce2c0628a',
    folder: 'sample-assets',
  },
};

const int = {
  rootURL: 'https://int.wallburners.art',
  cors: process.env.CORS ?? true,
  genInvoice: 'true',
  db: {
    host: 'mysql',
    user: 'wb',
    password: 'wb',
    name: 'wallburners',
  },
  play_integrity_account_file: process.env.GOOGLE_APPLICATION_CREDENTIALS
    ?? 'use GOOGLE_APPLICATION_CREDENTIALS',
  mail: {
    host: 'smtp.mail.amazon',
    user: 'xyz',
    password: '1234',
  },
  lost_password: {
    secret_b64: 'ATOX/fL0ONLuNrh5qhQWM6LOlvyJidYZsLrP0/qjuI0=',
  },
  attach_wallet: {
    secret_b64: 'Fux/oL0CSo1LfWJk+cJ53jcbz7PD0k5PQcnZGhYIFhw=',
  },
  auth: {
    secret_b64: 'W0H5sl359fIuG4Kvy+OY2ScWp2tUzon8sHj4ZtJs1Ek=',
  },
  app: {
    secret_b64: 'VTJeaGTPdahsavSezH9FpMhcyKZxXM2xaUlcL0EbhK4=',
  },
  payment: {
    secret_b64: 'AyOtMbW96yng5kX2lM6t5LlN/2WmioFDI2FyE2QBF9Q=',
    square: {
      locationId: 'LNCZ2XZHZA8P3',
      applicationId: 'sandbox-sq0idb-7fbsISIRXEZ84_cEOiBXzg',
      accessToken: 'EAAAEP7kpJC93IVFV0AZQ4jm2jQfL-YMrjuFs7uEdzNaPs2tgTmGfMy72StVss2o',
    },
  },
  xfer: {
    secret_b64: 'fsmis9OcTPthX4uTgflbPHZyloe6kSUghMPVn3qpHQ8=',
    validity_ms: 30 * 24 * 3600 * 1000,
  },
  checkmail: {
    secret_b64: 'q82is9OcTPIuG4Kvy+OY2ScWp2t6kSUghMPVn3qpvu8=',
  },
  eth: {
    provider: 'wss://sepolia.infura.io/ws/v3/ef3b43fd25fd49b2af6eac021cf5f265',
    burn_op_private_key_hex: '04dd9186899094df72e2fad034ef030bdb6380e953490686fd54ae03f97cb853',
  },
  asset: {
    private_key_hex: '02de31e7af4943c8ff56c9b5af18db05d789a1a1e9d3b60b9b0d884ce2c0628a',
    folder: 'sample-assets',
  },
};

const prod = {
  genInvoice: process.env.GEN_INVOICE ?? 'false',
  rootURL: process.env.ROOT_URL ?? 'https://wallburners.art',
  db: {
    host: process.env.DB_HOST ?? 'mysql',
    user: process.env.DB_USER ?? 'wb',
    password: process.env.DB_PWD ?? 'use ENV DB_PWD!',
    name: process.env.DB_NAME ?? 'wallburners',
  },
  play_integrity_account_file: process.env.GOOGLE_APPLICATION_CREDENTIALS
    ?? 'use GOOGLE_APPLICATION_CREDENTIALS',
  mail: {
    host: process.env.MAIL_HOST ?? 'smtp-relay.brevo.com',
    user: process.env.MAIL_USER ?? 'antoine@wallburners.art',
    password: process.env.MAIL_PWD ?? 'use ENV MAIL_PWD',
  },
  lost_password: {
    secret_b64: process.env.LOST_PASSWORD_SECRET_B64
      ?? 'use ENV LOST_PASSWORD_SECRET_B64',
  },
  attach_wallet: {
    secret_b64: process.env.ATTACH_WALLET_SECRET_B64
      ?? 'use ENV ATTACH_WALLET_SECRET_B64',
  },
  auth: {
    secret_b64: process.env.AUTH_SECRET_B64 ?? 'use ENV AUTH_SECRET_B64',
  },
  xfer: {
    secret_b64: process.env.XFER_SECRET_B64 ?? 'use ENV XFER_SECRET_B64',
  },
  app: {
    secret_b64: process.env.APP_SECRET_B64 ?? 'use ENV APP_SECRET_B64',
  },
  payment: {
    secret_b64: process.env.PAYMENT_SECRET_B64 ?? 'use ENV PAYMENT_SECRET_B64',
    square: {
      locationId: process.env.SQUARE_LOCATIONID ?? 'use ENV SQUARE_LOCATIONID',
      applicationId: process.env.SQUARE_APPID ?? 'use ENV SQUARE_APPID',
      accessToken: process.env.SQUARE_ACCESSTOKEN
        ?? 'use ENV SQUARE_ACCESSTOKEN',
    },
  },
  checkmail: {
    secret_b64: process.env.CHECKMAIL_SECRET_B64
      ?? 'use ENV CHECKMAIL_SECRET_B64',
  },
  eth: {
    provider: process.env.WEB3_PROVIDER
      ?? 'wss://mainnet.infura.io/ws/v3/f5987a8cc31f4cbf85109774f163904d',
    burn_op_private_key_hex: process.env.BURN_OP_PRIV_KEY_HEX
      ?? 'use ENV BURN_OP_PRIV_KEY_HEX',
  },
  asset: {
    private_key_hex: process.env.ASSET_PRIV_KEY_HEX
      ?? 'use ENV ASSET_PRIV_KEY_HEX',
    folder: process.env.ASSET_FOLDER ?? '/assets',
  },
};

const config = {
  dev,
  prod,
  int,
};

config[env].env = env;

export default config[env];
