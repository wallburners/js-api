import nodemailer from 'nodemailer';
import fs from 'fs';

import logger from './logger.js';
import config from '../config.js';

const TEST_FILE = '/var/tmp/wbmail-data.html';

class Mail {
  constructor() {
    let conf;
    if (config.env === 'dev') {
      this.forTesting = {
        history: [],
        //  history is not enough for integration tests (tests and code
        // under test in different processes)
        savedEmail: () => fs.readFileSync(TEST_FILE),
        cleanupEmail: () => fs.unlinkSync(TEST_FILE),
      };
      conf = { streamTransport: true };
    } else {
      conf = {
        host: config.mail.host,
        port: config.mail.port ?? 465,
        secure: config.mail.secure ?? true,
      };
    }
    if (config.mail.user !== undefined && config.mail.user !== null
      && config.mail.user !== '') {
      conf.auth = { user: config.mail.user, pass: config.mail.password };
    }
    this.transport = nodemailer.createTransport(conf);
  }

  send(data) {
    if (config.env !== 'prod') {
      data.from = `${config.env}-${data.from}`;
    }
    logger.info(`Sending email to ${data.to}`);
    logger.debug(`Email data: ${JSON.stringify(data)}`);
    if (this.forTesting) {
      this.forTesting.history.push(data);
      // For automated tests
      fs.writeFileSync(TEST_FILE, data.html);
    }
    // Result is handled here and never propagated elsewhere.
    this.transport.sendMail(data, (err, info) => {
      if (err) {
        logger.error(`Problem sending mail to ${data.to}: ${err.stack}`);
        logger.error(`Email data was: ${JSON.stringify(data)}`);
      } else {
        logger.info(`Email ${info.messageId} sent to ${info.accepted}`);
      }
    });
  }
}

export default new Mail();
