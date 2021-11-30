import ln from '../utils/LanguageNegotiator.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import collectorSvc from '../services/CollectorService.js';

class CreateCollectorParam {
  constructor(ethAddr, req) {
    const body = req.swagger.params.body.value;
    this.ethAddr = ethAddr;
    this.name = body.name;
    this.description = {};
    this.description[ln(req)] = body.description;
    this.email = body.email;
  }
}

async function createCollector(req, res) {
  //  Make sure the user is authenticated before allowing him/her to
  // create an account.
  logger.debug(`Creating collector - authentified ${req.authInfo.id}`);
  if (req.authInfo.id !== undefined) {
    res.status(409).send(`Collector already exists : ${req.authInfo.id}`);
  } else {
    const createParam = new CreateCollectorParam(req.authInfo.address, req);
    let collectorInfo;
    try {
      collectorInfo = await collectorSvc.createCollector(createParam);
      collectorInfo.description = ln(req, collectorInfo.description);
      res.status(200).send(collectorInfo);
    } catch (err) {
      if (err instanceof NotFoundError) {
        res.status(400).send({ message: err.message });
      } else {
        throw err;
      }
    }
  }
}

export default createCollector;
