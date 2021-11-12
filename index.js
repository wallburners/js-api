'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const express = require("express");
const bodyParser = require('body-parser');
const oasTools = require('oas-tools');
const jsyaml = require('js-yaml');

const logger = require('./utils/logger');
const web3 = require('./utils/web3');
const config = require('./config');

require('./controllers/EventController');

const app = express();
app.use(bodyParser.json({
  strict: false
}));
const serverPort = 8080;

const spec = fs.readFileSync(path.join(__dirname, '/api/oas-doc.yaml'), 'utf8');
const oasDoc = jsyaml.safeLoad(spec);

const options_object = {
  controllers: path.join(__dirname, './controllers'),
  loglevel: 'info',
  strict: true,
  router: true,
  validator: true
};

oasTools.configure(options_object);

oasTools.initialize(oasDoc, app, function() {
  http.createServer(app).listen(serverPort, function() {
    console.log("App running at http://localhost:" + serverPort);
    console.log("________________________________________________________________");
    if (options_object.docs !== false) {
      console.log('API docs (Swagger UI) available on http://localhost:' + serverPort + '/docs');
      console.log("________________________________________________________________");
    }
  });
});

app.get('/info', function(req, res) {
  res.send({
    info: "This API was generated using oas-generator!",
    name: oasDoc.info.title
  });
});
