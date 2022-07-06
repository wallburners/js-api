import logger from '../utils/logger.js';

import tagSvc from '../services/TagService.js';

async function getTagList(req, res) {
  const search = req.swagger.params.search.value;
  const dns = req.swagger.params.dns.value;
  const limit = req.swagger.params.limit.value ?? 100;
  const offset = req.swagger.params.offset.value ?? 0;
  try {
    const tags = await tagSvc.getTagList(search, dns, offset, limit);
    res.send({ tags, moreavailable: tags.length === limit });
  } catch (err) {
    logger.error(err.stack);
    res.status(500).send([{ message: err.message }]);
  }
}

export default getTagList;
