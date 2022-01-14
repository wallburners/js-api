import { marked } from 'marked';

import NotFoundError from '../utils/NotFoundError.js';

import ln from '../utils/LanguageNegotiator.js';
import logger from '../utils/logger.js';
import artistSvc from '../services/ArtistService.js';

async function getArtistById(req, res) {
  const artistId = req.swagger.params.id.value;
  try {
    const artistInfo = await artistSvc.getArtistById(artistId);
    artistInfo.description = marked.parse(ln(req, artistInfo.description));
    res.send(artistInfo);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default getArtistById;
