import logger from '../utils/logger.js';
import web3 from '../utils/web3.js';
import present from '../utils/present.js';
import NotFoundError from '../utils/NotFoundError.js';

import burnSvc from '../services/BurnService.js';
import assetSvc from '../services/AssetService.js';

import config from '../config.js';

async function getERC721Meta(req, res) {
  try {
    const burnId = web3.utils.numberToHex(req.swagger.params.id.value);
    const work = await burnSvc.getBurnInfoById(burnId, null);
    present(work, req);
    const artists = work.artists.map((a) => a.name).join(', ');
    const { rank } = work.editions[0].burns[0];
    const { id } = work.editions[0];
    const meta = {
      name: `${work.name} by ${artists} - ${rank}`,
      description: work.description,
      image: assetSvc.burnImg(id, rank),
      external_url: `${config.rootURL}/edition/${id}`,
      attributes: [
        { trait_type: 'Artists', value: artists },
      ],
    };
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
