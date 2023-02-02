import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import idSvc from './IDService.js';
import socialJsonSvc from './SocialJsonService.js';
import imgSvc from './ImgService.js';
import sqlSnippet from './SQLSnippet.js';

class ArtistShort {
  constructor(oneRow) {
    this.id = oneRow.id;
    this.dns = oneRow.dns;
    this.img = imgSvc.artistImg(oneRow.id, oneRow.dns);
    this.name = oneRow.name;
    if (oneRow.tags === null || oneRow.tags === undefined) {
      this.tags = [];
    } else {
      this.tags = JSON.parse(oneRow.tags).map((o) => o.t);
    }
  }
}

class ArtistInfo extends ArtistShort {
  constructor(oneRow) {
    super(oneRow);
    this.description = JSON.parse(oneRow.description);
    this.social = oneRow.social_json ? JSON.parse(oneRow.social_json) : {};
    this.workscount = parseInt(oneRow.works_count, 10);
  }
}

async function getArtistById(artistId) {
  const query = `SELECT id, name, dns, description, social_json,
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

async function createArtist(createParam) {
  const newId = await idSvc.getId('artist');
  const [res] = await sql.query(
    `INSERT INTO artist (id, name, dns, description)
        VALUES (?, ?, ?, ?)`,
    [
      newId, createParam.name, createParam.dns,
      JSON.stringify(createParam.description),
    ],
  );
  sql.checkInsertNoDupResult(
    res,
    `insert artist ${newId} - ${JSON.stringify(createParam)}`,
  );
  const newArtistInfo = await getArtistById(newId);
  return newArtistInfo;
}

async function setSocialMedia(artistId, media, profile) {
  await socialJsonSvc.setArtistSocial(artistId, media, profile);
  return getArtistById(artistId);
}

async function removeSocialMedia(artistId, media) {
  await socialJsonSvc.removeArtistSocial(artistId, media);
  return getArtistById(artistId);
}

async function getArtistShortByTerm(term, dnsList, limit, offset) {
  if (dnsList.length === 0) {
    throw new Error('List of domains is mandatory');
  }
  const qMarkList = dnsList.map(() => '?').join(',');
  const query = `SELECT id, name, dns,
                        ( ${sqlSnippet.tagsForArtist} ) tags
                 FROM artist
                 WHERE name LIKE ? AND dns IN (${qMarkList})
                 LIMIT ? OFFSET ?`;
  const [rows] = await sql.query(
    query,
    [`%${term}%`, ...dnsList, limit, offset],
  );
  return rows.map((row) => new ArtistShort(row));
}

export default {
  getArtistById,
  getArtistShortByTerm,
  createArtist,
  setSocialMedia,
  removeSocialMedia,
};
