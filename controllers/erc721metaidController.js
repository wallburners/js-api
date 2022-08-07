import logger from '../utils/logger.js';
import web3 from '../utils/web3.js';
import present from '../utils/present.js';
import NotFoundError from '../utils/NotFoundError.js';

import burnSvc from '../services/BurnService.js';

async function getERC721Meta(req, res) {
  try {
    const burnId = web3.utils.padLeft(
      web3.utils.numberToHex(req.swagger.params.id.value),
      64,
    );
    const contractAddr = req.swagger.params.contract?.value;
    const meta = await burnSvc.getERC721Meta(contractAddr, burnId);
    present(meta, req);
    res.send(meta);
  } catch (err) {
    if (err instanceof NotFoundError) {
      logger.warn(err.stack);
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.warn(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default getERC721Meta;
