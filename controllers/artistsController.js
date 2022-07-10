import logger from '../utils/logger.js';

import artistSvc from '../services/ArtistService.js';

async function getArtistList(req, res) {
  const search = req.swagger.params.search.value;
  const limit = req.swagger.params.limit.value ?? 100;
  const offset = req.swagger.params.offset.value ?? 0;
  const dnsParam = req.swagger.params.dns.value;
  const { authorized: { dns } } = req.authAdmin;
  let dnsFilter;
  if (dnsParam) {
    dnsFilter = Array.from(dns).filter((d) => d === dnsParam);
  } else {
    dnsFilter = Array.from(dns);
  }
  try {
    const artists = await artistSvc.getArtistShortByTerm(
      search,
      dnsFilter,
      limit,
      offset,
    );
    res.send({ artists, moreavailable: artists.length === limit });
  } catch (err) {
    logger.error(err.stack);
    res.status(500).send([{ message: err.message }]);
  }
}

export default getArtistList;
