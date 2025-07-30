import logger from '../utils/logger.js';

import contractSvc from '../services/ContractService.js';

async function addPartnerToReq(req, res, next) {
  const allContracts = await contractSvc.getAllContracts();
  let contract;
  const hostname = req.hostname.toLowerCase();
  for (let i = 0; i < allContracts.length; i++) {
    if (allContracts[i].dns.toLowerCase() === hostname
      || `xfer.${allContracts[i].dns.toLowerCase()}` === hostname
    ) {
      contract = allContracts[i];
      break;
    }
  }
  if (contract === undefined) {
    req.partnerDNS = allContracts[0].dns;
    logger.warn(
      `No contract found for ${hostname}. Using partnerDNS ${req.partnerDNS}.`,
    );
  } else {
    req.partnerDNS = contract.dns;
  }
  next();
}

export default addPartnerToReq;
