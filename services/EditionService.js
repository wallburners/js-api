import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import TechnicalError from '../utils/TechnicalError.js';
import NotFoundError from '../utils/NotFoundError.js';

import { Artwork } from '../models/Artwork.js';
import Edition from '../models/Edition.js';
import Burn from '../models/Burn.js';

import idSvc from './IDService.js';
import sqlSnippet from './SQLSnippet.js';

class EditionInfo extends Artwork {
  constructor(rows) {
    super(rows[0]);
    const edition = new Edition(rows[0]);
    this.editions = [edition];
    edition.burns = [];
    edition.total = 0;
    edition.left = 0;
    rows.forEach((row) => {
      const burn = new Burn(row);
      edition.total += 1;
      if (row.wei_price !== null) {
        edition.left += 1;
      }
      edition.burns.push(burn);
    });
    this.setPriceTags();
  }
}

async function getEditionInfo(editionId) {
  const query = `SELECT nft_id, rank, wei_price,
        encryption_status, edition_id, artwork_id,
        artwork.description artwork_description, visible, drop_date,
        artwork.name artwork_name, edition.name edition_name,
        edition.description edition_description, latitude, longitude,
        birth, charity_pct, charity.name charity_name,
        ${sqlSnippet.likeCount},
        ( ${sqlSnippet.artistsForArtwork} ) artists,
        ( ${sqlSnippet.curatorsForArtwork} ) curators,
        ( ${sqlSnippet.tagsForArtwork} ) tags,
        ( ${sqlSnippet.statsForArtwork} ) stats,
        ( ${sqlSnippet.exclPreviewForEdition} ) previews,
        ( ${sqlSnippet.collectorForBurn} ) collector
      FROM burn, artwork, edition
      LEFT JOIN charity ON edition.charity_id = charity.id
      WHERE burn.edition_id=edition.id
      AND edition.artwork_id = artwork.id
      AND edition.id=?
      ORDER BY rank`;
  logger.debug(`Getting edition info with ${query}`);
  const [rows] = await sql.query(query, [editionId]);
  if (rows.length === 0) {
    throw new NotFoundError(`Edition ${editionId} not found`);
  }
  return new EditionInfo(rows);
}

async function createEdition(createParam) {
  const newId = await idSvc.getId('edition');
  logger.debug(`Creating edition with id ${newId}`);
  const [res] = await sql.query(
    `INSERT INTO edition (id, artwork_id, name, description)
        VALUES (?, ?, ?, ?)`,
    [newId, createParam.artworkId,
      createParam.name, JSON.stringify(createParam.description),
    ],
  );
  if (res.affectedRows !== 1) {
    throw new TechnicalError(
      `Unable to insert edition ${newId} for ${createParam.artworkId}`,
    );
  }
  return newId;
}

export default { createEdition, getEditionInfo };
