const ln = require('../utils/LanguageNegotiator');
const logger = require('../utils/logger');

const collectorSvc = require('../services/CollectorService');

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
  logger.debug(`Creating collector - authentified ${req.authInfo.id}`);
  if (req.authInfo.id !== undefined) {
    res.status(409).send(`Collector already exists : ${req.authInfo.id}`)
  } else {
    const createParam = new CreateCollectorParam(req.authInfo.address, req);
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
