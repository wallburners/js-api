import DuplicateError from '../utils/DuplicateError.js';
import present from '../utils/present.js';
import LN from '../utils/LanguageNegotiator.js';
import logger from '../utils/logger.js';

import collectorSvc from '../services/CollectorService.js';

class CreateCollectorParam {
  constructor(req, ethAddr) {
    const body = req.swagger.params.body.value;
    if (ethAddr) {
      this.ethAddr = ethAddr;
    }
    this.name = body.name;
    this.description = {};
    if (body.rawdescription) {
      this.description[new LN(req).best()] = body.rawdescription;
    } else {
      this.description[new LN(req).best()] = '';
    }
    this.email = body.email;
    this.dns = req.partnerDNS;
    if (body.password) {
      this.password = body.password;
    }
  }
}

async function createCollector(req, res) {
  let createParam;
  if (req.authInfo) {
    //  Make sure the user is authenticated before allowing him/her to
    // create an account.
    if (req.authInfo.id !== undefined) {
      res.status(409).send([{
        message: `Collector already exists : ${req.authInfo.id}`,
      }]);
    } else {
      logger.debug(`Creating collector for addr ${req.authInfo.address}`);
      createParam = new CreateCollectorParam(req, req.authInfo.address);
    }
  } else if (req.swagger.params.body.value.password) {
    // Public role but password provided.
    createParam = new CreateCollectorParam(req);
    logger.debug(`Creating collector with password for ${createParam.email}`);
  } else {
    // Public role. Must have a login/pwd.
    res.status(400).send([{ message: 'password is mandatory' }]);
  }
  if (createParam) {
    let collectorInfo;
    try {
      collectorInfo = await collectorSvc.createCollector(createParam);
      present(collectorInfo, req, true);
      res.status(200).send(collectorInfo);
    } catch (err) {
      if (err instanceof DuplicateError) {
        logger.warn(err.message);
        res.status(409).send([{ message: err.message }]);
      } else {
        logger.error(err.stack);
        res.status(500).send([{ message: err.message }]);
      }
    }
  }
}

export default createCollector;
