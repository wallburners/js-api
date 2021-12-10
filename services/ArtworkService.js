import sql from '../utils/db.js';
import NotFoundError from '../utils/NotFoundError.js';
import logger from '../utils/logger.js';

import { Artwork } from '../models/Artwork.js';
import Edition from '../models/Edition.js';
import Burn from '../models/Burn.js';

import sqlSnippet from './SQLSnippet.js';

class ArtworkInfo extends Artwork {
  constructor(artworkToBurnRows) {
    super(artworkToBurnRows[0]);
    let edition = null;
    this.editions = [];
    for (let i = 0; i < artworkToBurnRows.length; i++) {
      const row = artworkToBurnRows[i];
      // edition_id is 64 bits : some day it won't fit in a Number...
      if (edition === null || edition.id !== row.edition_id.toString()) {
        edition = new Edition(row);
        edition.total = 0;
        edition.left = 0;
        edition.burns = [];
        this.editions.push(edition);
      }
      const burn = new Burn(row);
      edition.total += 1;
      if (row.collector === null) {
        edition.left += 1;
      }
      edition.burns.push(burn);
    }
    this.setPriceTags();
  }
}

async function getArtworkById(artworkId) {
  const queryArtwork = `SELECT nft_id, rank, wei_price,
        encryption_status, edition_id, edition_description, artwork_id,
        edition_name, charity_pct, charity_name,
        artwork_description, artwork_name, drop_date,
        latitude, longitude, like_count, artists, galleries, tags, birth, stats,
        ( ${sqlSnippet.collectorForBurn} ) collector
      FROM burn,
        ( SELECT edition.id, artwork_id, edition.name edition_name,
            description edition_description, charity.name charity_name,
            charity_pct
          FROM edition
          LEFT JOIN charity ON edition.charity_id=charity.id ) richedition,
        ( SELECT id, description artwork_description,
            name artwork_name, latitude, longitude, birth, drop_date,
            (SELECT count(*) FROM artwork_like
             WHERE artwork_like.artwork_id=artwork.id) like_count,
            ( ${sqlSnippet.artistsForArtwork} ) artists,
            ( ${sqlSnippet.galleriesForArtwork} ) galleries,
            ( ${sqlSnippet.tagsForArtwork} ) tags,
            ( ${sqlSnippet.statsForArtwork} ) stats
          FROM artwork ) richartwork
      WHERE burn.edition_id=richedition.id
      AND richedition.artwork_id = richartwork.id
      AND richartwork.id=?
      ORDER BY edition_id`;
  logger.debug(`Getting artwork info with ${queryArtwork}`);
  const [artworkRows] = await sql.query(queryArtwork, [artworkId]);
  if (artworkRows.length === 0) {
    throw new NotFoundError(`Artwork ${artworkId} not found`);
  }
  return new ArtworkInfo(artworkRows);
}

export default { getArtworkById };
