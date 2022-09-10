import logger from '../utils/logger.js';
import LN from '../utils/LanguageNegotiator.js';

import artworkSvc from '../services/ArtworkService.js';

async function findWorkByTag(req, res) {
  try {
    const tag = req.swagger.params.tag.value;
    const userId = req.authInfo?.id;
    const dns = req.partnerDNS;
    const workArray = await artworkSvc.getArtworkShortByTag(tag, dns, userId);
    const ln = new LN(req);
    workArray.forEach((work) => {
      work.hideInvisibleCollectors(userId, ln);
      work.present(ln);
    });
    res.send({ moreavailable: false, works: workArray });
  } catch (err) {
    logger.error(err.stack);
    res.status(500).send([{ message: err.message }]);
  }
}

export default findWorkByTag;
