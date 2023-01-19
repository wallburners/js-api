import nodemailer from 'nodemailer';
import fs from 'fs';

import logger from './logger.js';
import config from '../config.js';

class Mail {
  constructor() {
    this.test = (config.env === 'dev');
    this.history = [];
    this.TEST_FILE = '/var/tmp/wbmail-data.html';
    let conf;
    if (this.test) {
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

  /**
   * Only for tests.
   */
  savedEmail() {
    return fs.readFileSync(this.TEST_FILE);
  }

  cleanupEmail() {
    return fs.unlinkSync(this.TEST_FILE);
  }

  send(data) {
    this.history.push(data);
    if (config.env !== 'prod') {
      data.from = `${config.env}-${data.from}`;
    }
    logger.info(`Sending email to ${data.to}`);
    logger.debug(`Email data: ${JSON.stringify(data)}`);
    if (this.test) {
      // For automated tests
      fs.writeFileSync(this.TEST_FILE, data.html);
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
