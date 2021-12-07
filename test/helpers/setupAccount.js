import NotFoundError from '../../utils/NotFoundError.js';

import collectorSvc from '../../services/CollectorService.js';

/**
 * @params {string} eth address of the wallet (starts with 0x).
 */
async function ensureWalletCollector(eth) {
  try {
    const collId = await collectorSvc.getCollectorIdByWallet(eth);
    return collId;
  } catch (err) {
    if (err instanceof NotFoundError) {
      const collInfo = await collectorSvc.createCollector({
        name: `Mr Robot ${eth}`,
        description: { en: 'No bio!' },
        ethAddr: eth,
        email: `${eth}@wallburners.art`,
      });
      return collInfo.id;
    }
    throw err;
  }
}

export default ensureWalletCollector;
