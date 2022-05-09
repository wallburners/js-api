import contractSvc from '../services/ContractService.js';

const allContracts = await contractSvc.getAllContracts();

async function addPartnerToReq(req, res, next) {
  let contract;
  for (let i = 0; i < allContracts.length; i++) {
    if (allContracts[i].dns.toLowerCase() === req.hostname.toLowerCase()) {
      contract = allContracts[i];
      break;
    }
  }
  if (contract === undefined) {
    req.partnerDNS = allContracts[0].dns;
  } else {
    req.partnerDNS = contract.dns;
  }
  next();
}

export default addPartnerToReq;
