import logger from '../utils/logger.js';

import burnSvc from './BurnService.js';
import editionSvc from './EditionService.js';

/**
 *  Removes as many burns as it can keeping rareness, keeping one on sale
 * not touching the ones already minted and stopping sale on the unsold
 * that would trigger a rareness change.
 */
const MODE = { DELETE: 1, STOP_SALE: 2 };
async function purgeUnsold(editionId, keepOnSale = 0, modeparam = MODE.DELETE) {
  let mode = modeparam;
  const work = await editionSvc.getEditionInfo(editionId);
  const { burns } = work.editions[0];
  let { left } = work.editions[0];
  //  It is important to do this in reverse order, so await in loop is
  // the only option here.
  for (let i = burns.length - 1; i >= 0 && left > keepOnSale; i -= 1) {
    const { rank } = burns[i];
    if (mode === MODE.DELETE) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await burnSvc.deleteBurn(editionId, rank);
        left -= 1;
      } catch (err) {
        if (err instanceof burnSvc.RarenessChangeError) {
          // We change mode and retry the current one
          mode = MODE.STOP_SALE;
        } else if (err instanceof burnSvc.NFTExistsError) {
          mode = MODE.STOP_SALE;
          // Alternative to this is an extra boolean which is less readable
          // eslint-disable-next-line no-continue
          continue;
        } else {
          throw err;
        }
      }
    }
    if (mode === MODE.STOP_SALE) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await burnSvc.stopSale(editionId, rank, null);
        left -= 1;
      } catch (err) {
        if (err instanceof burnSvc.NotOwnerError) {
          logger.debug(`${editionId}/${rank} has owner, cannot stop sale`);
        } else if (err instanceof burnSvc.NotOnSaleError) {
          logger.debug(`${editionId}/${rank} already not for sale`);
        } else {
          throw err;
        }
      }
    }
  }
}

export default {
  MODE,
  purgeUnsold,
};
