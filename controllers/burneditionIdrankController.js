import ln from '../utils/LanguageNegotiator.js';
import NotFoundError from '../utils/NotFoundError.js';

import burnSvc from '../services/BurnService.js';

async function getBurnInfo(req, res) {
  const edId = req.swagger.params.editionId.value;
  const rank = parseInt(req.swagger.params.rank.value, 10);
  try {
    const burn = await burnSvc.getBurnInfo(edId, rank);
    burn.description = ln(req, burn.description);
    for (let i = 0; i < burn.editions.length; i += 1) {
      burn.editions[i].techdetails = ln(req, burn.editions[i].techdetails);
    }
    const collectorId = req.authInfo === undefined ? null : req.authInfo.id;
    burn.hideInvisibleCollectors(collectorId);
    res.send(burn);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send(`No burn for ${edId}/${rank}`);
    } else {
      throw err;
    }
  }
}

export default getBurnInfo;
