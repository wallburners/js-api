import NotFoundError from '../../utils/NotFoundError.js';

import collectorSvc from '../../services/CollectorService.js';
import contractSvc from '../../services/ContractService.js';

/**
 * @params {string} eth address of the wallet (starts with 0x).
 */
async function ensureWalletCollector(accountAddr, dns = 'wallburners.art') {
  const eth = accountAddr ?? (await contractSvc.getContractByDns(dns)).addr;
  try {
    const coll = await collectorSvc.getCollectorByWalletAndDomain(eth, dns);
    return coll.id;
  } catch (err) {
    if (err instanceof NotFoundError) {
      const collInfo = await collectorSvc.createCollector({
        name: `Mr Robot ${eth}`,
        description: { en: 'No bio!' },
        ethAddr: eth,
        email: `${eth}@wallburners.art`,
        dns,
      });
      return collInfo.id;
    }
    throw err;
  }
}

export default ensureWalletCollector;
