'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const express = require("express");
const bodyParser = require('body-parser');
const oasTools = require('oas-tools');
const jsyaml = require('js-yaml');
const multer = require('multer');
const upload = multer();

const logger = require('./utils/logger');
const web3 = require('./utils/web3');
const config = require('./config');

require('./controllers/EventController');
const {wbrAuth} = require('./controllers/AuthenticationController');

const app = express();
app.use(bodyParser.json({
  strict: false
}));
app.use(upload.any());

const serverPort = 8080;

const spec = fs.readFileSync(path.join(__dirname, '/api/oas-doc.yaml'), 'utf8');
const oasDoc = jsyaml.safeLoad(spec);

const options_object = {
  controllers: path.join(__dirname, './controllers'),
  loglevel: 'info',
  strict: true,
  router: true,
  validator: true,
  oasSecurity: true,
  securityFile: {
    wbrAuth: wbrAuth,
  }
};

oasTools.configure(options_object);

oasTools.initialize(oasDoc, app, function() {
  http.createServer(app).listen(serverPort, function() {
    logger.info(`App running at http://localhost:${serverPort}`);
    if (options_object.docs !== false) {
      logger.info(
        `API docs (Swagger UI) at http://localhost:${serverPort}/docs`
      );
    }
  });
});
