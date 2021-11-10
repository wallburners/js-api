'use strict';

const ln = require('../utils/LanguageNegotiator');

const collectorSvc = require('../services/CollectorService');
const authSvc = require('../services/AuthenticationService');

class CreateCollectorParam {
  constructor(eth_addr, req) {
    const body = req.swagger.params.body.value;
    this.eth_addr = eth_addr;
    this.name = body.name;
    this.description = {};
    this.description[ln(req)] = body.description;
    this.email = body.email;
  };
}

module.exports.createCollector =
    async function createCollector(req, res, next) {
  //  Make sure the user is authenticated before allowing him/her to
  // create an account.
  try {
    await authSvc.getAuthentication(req.headers['authorization']);
  } catch (err) {
    if (err instanceof authSvc.InvalidHeader
        || err instanceof authSvc.ExpiredHeader) {
      const challenge = authSvc.createChallenge();
      res.setHeader('WWW-Authenticate',
          `Bearer realm="wbr", challenge="${challenge}"`);
      res.status(401).send({"error": err});
      return;
    } else if (!err instanceof authSvc.NoCollectorForWalletError) {
      throw err;
    }
    const createParam = new CreateCollectorParam(err.eth_addr, req);
    let collectorInfo;
    try {
      collectorInfo = await collectorSvc.createCollector(createParam);
      collectorInfo.description = ln(req, collectorInfo.description);
      res.status(200).send(collectorInfo);
    } catch (err) {
       throw err;
    }
  }
};
