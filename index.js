import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import bodyParser from 'body-parser';
import jsyaml from 'js-yaml';
import multer from 'multer';
import cors from 'cors';

import oasTools from 'oas-tools';

import logger from './utils/logger.js';
import sql from './utils/db.js';
import config from './config.js';

import './controllers/EventController.js';
import { wbrAuth, googleAuth } from './controllers/AuthenticationController.js';
import sendBurn from './controllers/CheatController.js';
import checkMail from './controllers/CheckMailController.js';
import healthCheck from './controllers/HealthCheckController.js';
import demoQRCode from './controllers/DemoQRCodeController.js';
import appleAppSiteAssociation
  from './controllers/AppleAppSiteAssociationController.js';
import androidAssetLinks from './controllers/AndroidAssetLinksController.js';
import partnerMW from './controllers/PartnerMiddleware.js';

import buySvc from './services/BuyService.js';

const app = express();
const upload = multer();
// Increase default limit to accept images for collectors avatars.
app.use(bodyParser.json({ strict: false, limit: '5mb' }));
app.use(upload.any());
app.use(partnerMW);
app.use((req, res, next) => {
  sql.runWithCnx(next);
});

if (config.cors) {
  app.use(cors({
    origin: true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    exposedHeaders: 'WWW-Authenticate',
  }));
}
if (config.env !== 'prod') {
  app.get('/cheat/sendburn/:wallet', sendBurn);
}
if (config.genInvoice === 'true') {
  // Automate generation of invoicesi every hour
  setInterval(async () => {
    logger.info('Starting invoice generation');
    await buySvc.pendingInvoices();
    logger.info('Invoice generation complete');
  }, 3600 * 1000);
}
app.get('/checkmail/:token', checkMail);
app.get('/demoQRCode', cors({ origin: 'https://ownlee.me' }), demoQRCode);
app.get('/', healthCheck);
app.get('/.well-known/apple-app-site-association', appleAppSiteAssociation);
app.get('/.well-known/assetlinks.json', androidAssetLinks);

const imgPath = path.join(config.asset.folder, 'img');
app.use('/img', express.static(imgPath));
const exclusivePath = path.join(config.asset.folder, 'exclusive');
app.use('/exclusive', express.static(exclusivePath));

const serverPort = 8080;

const thisDirname = path.dirname(fileURLToPath(import.meta.url));
const oasFileName = path.resolve(thisDirname, 'api', 'oas-doc.yaml');
const spec = fs.readFileSync(oasFileName, 'utf8');
const oasDoc = jsyaml.safeLoad(spec);

const oasOptions = {
  controllers: path.join(thisDirname, 'controllers', 'oas'),
  loglevel: 'info',
  strict: true,
  router: true,
  validator: true,
  oasSecurity: true,
  securityFile: { wbrAuth, googleAuth },
};

oasTools.configure(oasOptions);

oasTools.initialize(oasDoc, app, () => {
  http.createServer(app).listen(serverPort, () => {
    logger.info(`App running at http://localhost:${serverPort}`);
    if (oasOptions.docs !== false) {
      logger.info(
        `API docs (Swagger UI) at http://localhost:${serverPort}/docs`,
      );
    }
  });
});
