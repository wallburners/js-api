import present from '../utils/present.js';
import LN from '../utils/LanguageNegotiator.js';
import logger from '../utils/logger.js';

import collectorSvc from '../services/CollectorService.js';

class CreateCollectorParam {
  constructor(ethAddr, req) {
    const body = req.swagger.params.body.value;
    this.ethAddr = ethAddr;
    this.name = body.name;
    this.description = {};
    if (body.rawdescription) {
      this.description[new LN(req).best()] = body.rawdescription;
    } else {
      this.description[new LN(req).best()] = '';
    }
    this.email = body.email;
    this.dns = req.partnerDNS;
  }
}

async function createCollector(req, res) {
  //  Make sure the user is authenticated before allowing him/her to
  // create an account.
  logger.debug(`Creating collector - authentified ${req.authInfo.id}`);
  if (req.authInfo.id !== undefined) {
    res.status(409).send([{
      message: `Collector already exists : ${req.authInfo.id}`,
    }]);
  } else {
    const createParam = new CreateCollectorParam(req.authInfo.address, req);
    let collectorInfo;
    try {
      collectorInfo = await collectorSvc.createCollector(createParam);
      present(collectorInfo, req, true);
      res.status(200).send(collectorInfo);
    } catch (err) {
      logger.error(err.stack);
      res.status(500).send({ message: err.message });
    }
  }
}

export default createCollector;
