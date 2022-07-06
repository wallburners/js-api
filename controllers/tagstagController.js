import NotFoundError from '../utils/NotFoundError.js';
import present from '../utils/present.js';
import logger from '../utils/logger.js';

import tagSvc from '../services/TagService.js';

async function getTagInfo(req, res) {
  const tag = req.swagger.params.tag.value;
  try {
    const tagInfo = await tagSvc.getTagInfo(tag, req.partnerDNS);
    present(tagInfo, req);
    res.send(tagInfo);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default getTagInfo;
