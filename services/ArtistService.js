import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';
import assetSvc from './AssetService.js';
import sqlSnippet from './SQLSnippet.js';

class ArtistInfo {
  constructor(oneRow) {
    this.id = oneRow.id;
    this.img = assetSvc.artistImg(oneRow.id);
    this.name = oneRow.name;
    this.description = JSON.parse(oneRow.description);
    this.social = oneRow.social_json ? JSON.parse(oneRow.social_json) : {};
    this.workscount = parseInt(oneRow.works_count, 10);
    if (oneRow.tags === null) {
      this.tags = [];
    } else {
      this.tags = JSON.parse(oneRow.tags);
    }
  }
}

async function getArtistById(artistId) {
  const query = `SELECT id, name, description, social_json,
                        ( ${sqlSnippet.tagsForArtist} ) tags,
                        ( SELECT COUNT(*) FROM creator
                          WHERE creator.artist_id = artist.id ) works_count
                 FROM artist
                 WHERE id = ?`;
  logger.debug(`Getting artist ${artistId} with ${query}`);
  const [rows] = await sql.query(query, [artistId]);
  if (rows.length === 0) {
    throw new NotFoundError(`No artist for id ${artistId}`);
  }
  if (rows.length > 1) {
    logger.error(`Too many artists for id ${artistId})`);
  }
  return new ArtistInfo(rows[0]);
}

export default { getArtistById };
