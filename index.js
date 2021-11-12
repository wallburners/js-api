'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const express = require("express");
const oasTools = require('oas-tools');
const jsyaml = require('js-yaml');

const logger = require('./utils/logger');
const web3 = require('./utils/web3');
const wallburners = require('./Wallburners.json');
const config = require('./config');

const app = express();
const bodyParser = require('body-parser');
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

/*const subscription = web3.eth.subscribe('logs', {
  address: [config.eth.WB_address],
}, function(error, result) {
  if (error) {
    logger.error(`problem subscibing to logs: ${error}`);
  }
})
.on("connected", function(subscriptionId){
  logger.debug(`Subscirbed to logs with id: ${subscriptionId}`);
})
.on("data", function(log){
  logger.debug(`Got data from blockchain: ${JSON.stringify(log)}`);
})
.on("changed", function(log){
  logger.debug(`Got changed from blockchain: ${JSON.stringify(log)}`);
});
*/

const WB = new web3.eth.Contract(wallburners.abi, config.eth.WB_address);

const evtEmitter = WB.events.Transfer()
.on("connected", function(subscriptionId){
  logger.debug(`Subscribed to events with id: ${subscriptionId}`);
})
.on("data", function(log){
  logger.debug(`Got event data from blockchain: ${JSON.stringify(log)}`);
})
.on("changed", function(log){
  logger.debug(`Got event changed from blockchain: ${JSON.stringify(log)}`);
})
.on("error", function(error, receipt){
  logger.debug(`Rejected transaction: ${JSON.stringify(error)}
    ${JSON.stringify(receipt)}`);
});
