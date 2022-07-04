import logger from '../utils/logger.js';

import artworkSvc from '../services/ArtworkService.js';

async function getWorkList(req, res) {
  const search = req.swagger.params.search.value;
  const limit = req.swagger.params.limit.value ?? 100;
  const offset = req.swagger.params.offset.value ?? 0;
  const { authorized: { dns } } = req.authAdmin;
  try {
    const works = await artworkSvc.getArtworkShortByTerm(
      search,
      Array.from(dns),
      limit,
      offset,
    );
    res.send({ works, moreavailable: works.length === limit });
  } catch (err) {
    logger.error(err.stack);
    res.status(500).send([{ message: err.message }]);
  }
}

export default getWorkList;
