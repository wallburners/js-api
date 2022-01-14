import logger from '../utils/logger.js';

import signedCopySvc from '../services/SignedCopyService.js';

async function getSignedCopyOffers(req, res) {
  const burnId = req.swagger.params.burnId.value;
  try {
    const offers = await signedCopySvc.getSignedCopyOffers(
      burnId,
      req.authInfo.id,
    );
    res.send(offers);
  } catch (err) {
    if (err instanceof signedCopySvc.NotOwnerError) {
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default getSignedCopyOffers;
