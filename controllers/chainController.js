import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import contractSvc from '../services/ContractService.js';

async function getChainInfo(req, res) {
  const dns = req.partnerDNS;
  try {
    const contractInfo = await contractSvc.getContractByDns(dns);
    const contract = await contractInfo.smartContract();
    const chainid = (await contract.getChainId()).toString();
    res.send({
      symbol: contractInfo.symbol,
      chainid,
    });
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default getChainInfo;
