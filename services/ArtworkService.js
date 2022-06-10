import sql from '../utils/db.js';
import NotFoundError from '../utils/NotFoundError.js';
import logger from '../utils/logger.js';

import { Artwork, ArtworkShort } from '../models/Artwork.js';
import Edition from '../models/Edition.js';
import Burn from '../models/Burn.js';

import sqlSnippet from './SQLSnippet.js';
import idSvc from './IDService.js';
import whitelistSvc from './WhitelistService.js';

class ArtworkInfo extends Artwork {
  constructor(artworkToBurnRows, wlEditionArray) {
    super(artworkToBurnRows[0]);
    let edition = null;
    this.editions = [];
    for (let i = 0; i < artworkToBurnRows.length; i++) {
      const row = artworkToBurnRows[i];
      // edition_id is 64 bits : some day it won't fit in a Number...
      if (edition === null || edition.id !== row.edition_id.toString()) {
        edition?.setRareness();
        edition = new Edition(row);
        edition.total = 0;
        edition.left = 0;
        edition.burns = [];
        this.editions.push(edition);
      }
      if (row.rank !== null) {
        const burn = new Burn(row);
        edition.total += 1;
        if (row.wei_price !== null) {
          edition.left += 1;
        }
        edition.burns.push(burn);
      }
    }
    edition.setRareness();
    this.applyWhitelist(wlEditionArray);
    this.setPriceTags();
  }
}

async function createArtwork(createParam) {
  const newId = await idSvc.getId('artwork');
  logger.debug(`Creating artwork with id ${newId}`);
  const insertColumns = ['id', 'name', 'description', 'birth'];
  const insertValues = [
    newId, createParam.name, JSON.stringify(createParam.description),
    createParam.birth,
  ];
  if (createParam.latitude) {
    insertColumns.push('latitude', 'longitude');
    insertValues.push(createParam.latitude, createParam.longitude);
  }
  if (createParam.dropdate) {
    insertColumns.push('drop_date');
    insertValues.push(createParam.dropdate);
  }
  if (createParam.contractid) {
    insertColumns.push('contract_id');
    insertValues.push(createParam.contractid);
  }
  const [res] = await sql.query(
    `INSERT INTO artwork (${insertColumns.join(',')})
     VALUES (${insertColumns.map(() => '?').join(',')})`,
    insertValues,
  );
  sql.checkInsertNoDupResult(
    res,
    `Artwork: ${JSON.stringify(createParam)}, ${insertColumns}/${insertValues}`,
  );
  return newId;
}

async function getArtworkById(artworkId, collectorId, collectorEth) {
  const queryArtwork = `SELECT ${sqlSnippet.workEditionBurnFields('a')}
        like_count, a.*, artists, curators, tags, stats,
        ( ${sqlSnippet.collectorForBurn} ) collector,
        ( ${sqlSnippet.pendingOwnerForBurn} ) pending_owner_addr
      FROM ( SELECT id, description,
               name, latitude, longitude, birth, drop_date, contract_id,
               ${sqlSnippet.likeCount(collectorId)},
               ( ${sqlSnippet.artistsForArtwork} ) artists,
               ( ${sqlSnippet.curatorsForArtwork} ) curators,
               ( ${sqlSnippet.tagsForArtwork} ) tags,
               ( ${sqlSnippet.statsForArtwork} ) stats
             FROM artwork ) a,
        edition
      LEFT JOIN burn ON burn.edition_id = edition.id
      LEFT JOIN charity ON edition.charity_id = charity.id
      WHERE edition.artwork_id = a.id
      AND a.id=?
      ORDER BY edition_id`;
  logger.debug(`Getting artwork info with ${queryArtwork}`);
  const wlP = whitelistSvc.getWhitelist(artworkId, collectorEth);
  const [artworkRows] = await sql.query(queryArtwork, [artworkId]);
  if (artworkRows.length === 0) {
    throw new NotFoundError(`Artwork ${artworkId} not found`);
  }
  const wlEditionArray = await wlP;
  return new ArtworkInfo(artworkRows, wlEditionArray);
}

async function getArtworkShortByCollector(collectorId, userId) {
  const query = `SELECT ${sqlSnippet.shortArtworkFields}
        showOwnerCount,
        ${sqlSnippet.likeCount(userId)},
        ${sqlSnippet.inWhitelist(userId)},
        ( ${sqlSnippet.artistsForArtwork} ) artists,
        ( ${sqlSnippet.curatorsForArtwork} ) curators,
        ( ${sqlSnippet.tagsForArtwork} ) tags,
        ( ${sqlSnippet.salesInfoForArtwork} ) sales_info,
        ( ${sqlSnippet.collectorsForArtwork} ) collectors
      FROM artwork,
           ( SELECT artwork_id, SUM(show_owner) showOwnerCount
             FROM edition, burn
             WHERE burn.owner_id=?
             AND burn.edition_id=edition.id
             GROUP BY artwork_id ) owned_work
      WHERE owned_work.artwork_id=artwork.id`;
  logger.debug(`Get list of artworks owned by ${collectorId} with ${query}`);
  const [rows] = await sql.query(query, [collectorId]);
  return rows.map((oneRow) => new ArtworkShort(oneRow));
}

async function getArtworkShortByCurator(curatorId, userId) {
  const query = `SELECT ${sqlSnippet.shortArtworkFields}
        ${sqlSnippet.likeCount(userId)},
        ${sqlSnippet.inWhitelist(userId)},
        ( ${sqlSnippet.artistsForArtwork} ) artists,
        ( ${sqlSnippet.curatorsForArtwork} ) curators,
        ( ${sqlSnippet.tagsForArtwork} ) tags,
        ( ${sqlSnippet.salesInfoForArtwork} ) sales_info,
        ( ${sqlSnippet.collectorsForArtwork} ) collectors
      FROM artwork
      WHERE curator_id=?`;
  logger.debug(`Get list of artworks curated by ${curatorId} with ${query}`);
  const [rows] = await sql.query(query, [curatorId]);
  return rows.map((oneRow) => new ArtworkShort(oneRow));
}

async function getArtworkShortByTag(tag, userId) {
  const query = `SELECT ${sqlSnippet.shortArtworkFields}
        ${sqlSnippet.likeCount(userId)},
        ${sqlSnippet.inWhitelist(userId)},
        ( ${sqlSnippet.artistsForArtwork} ) artists,
        ( ${sqlSnippet.curatorsForArtwork} ) curators,
        ( ${sqlSnippet.tagsForArtwork} ) tags,
        ( ${sqlSnippet.salesInfoForArtwork} ) sales_info,
        ( ${sqlSnippet.collectorsForArtwork} ) collectors
      FROM artwork, artwork_tag
      WHERE artwork_tag.artwork_id=artwork.id
      AND artwork_tag.tag=?`;
  logger.debug(`Get list of artworks with tag ${tag} with ${query}`);
  const [rows] = await sql.query(query, [tag]);
  return rows.map((oneRow) => new ArtworkShort(oneRow));
}

async function getArtworkShortByArtist(artistId, userId) {
  const query = `SELECT ${sqlSnippet.shortArtworkFields}
        ${sqlSnippet.likeCount(userId)},
        ${sqlSnippet.inWhitelist(userId)},
        ( ${sqlSnippet.artistsForArtwork} ) artists,
        ( ${sqlSnippet.curatorsForArtwork} ) curators,
        ( ${sqlSnippet.tagsForArtwork} ) tags,
        ( ${sqlSnippet.salesInfoForArtwork} ) sales_info,
        ( ${sqlSnippet.collectorsForArtwork} ) collectors
      FROM artwork, creator
      WHERE creator.artwork_id=artwork.id
      AND creator.artist_id=?`;
  logger.debug(`Get list of artworks for artist ${artistId} with ${query}`);
  const [rows] = await sql.query(query, [artistId]);
  return rows.map((oneRow) => new ArtworkShort(oneRow));
}

async function getArtworkShortByTerm(term, contractId, limit, offset) {
  const params = [`%${term}%`];
  let andContract = '';
  if (contractId !== undefined && contractId !== null) {
    andContract = 'AND contract_id=?';
    params.push(contractId);
  }
  params.push(limit, offset ?? 0);
  const query = `SELECT ${sqlSnippet.shortArtworkFields}
        ${sqlSnippet.likeCount(null)},
        ( ${sqlSnippet.artistsForArtwork} ) artists,
        ( ${sqlSnippet.curatorsForArtwork} ) curators,
        ( ${sqlSnippet.tagsForArtwork} ) tags,
        ( ${sqlSnippet.salesInfoForArtwork} ) sales_info,
        ( ${sqlSnippet.collectorsForArtwork} ) collectors
      FROM artwork
      WHERE name LIKE ? ${andContract}
      LIMIT ? OFFSET ?`;
  logger.debug(`Get list of artworks by term with ${query} and ${params}`);
  const [rows] = await sql.query(query, params);
  return rows.map((oneRow) => new ArtworkShort(oneRow));
}

class UndeletableArtworkHasNFTError extends Error {
  constructor(id) {
    super(`Cannot delete artwork ${id} : it had NFTs minted !!!`);
  }
}

async function deleteArtwork(artworkId) {
  const query = `SELECT nft_id FROM edition, burn
        WHERE artwork_id=?
        AND burn.edition_id=edition.id
        AND nft_id IS NOT NULL`;
  const [rows] = await sql.query(query, [artworkId]);
  if (rows.length !== 0) {
    throw new UndeletableArtworkHasNFTError(artworkId);
  }
  logger.debug(`Deleting artwork ${artworkId}`);
  let [res] = await sql.query(
    'DELETE FROM artwork_tag WHERE artwork_id=?',
    [artworkId],
  );
  sql.checkDelete(res, `Delete tags for work ${artworkId}`);
  [res] = await sql.query(
    'DELETE FROM creator WHERE artwork_id=?',
    [artworkId],
  );
  sql.checkDelete(res, `Delete creator for work ${artworkId}`);
  [res] = await sql.query(
    `DELETE FROM asset
     WHERE edition_id IN (SELECT edition.id FROM edition WHERE artwork_id=?)`,
    [artworkId],
  );
  sql.checkDelete(res, `Delete assets for work ${artworkId}`);
  [res] = await sql.query(
    `DELETE FROM burn
     WHERE edition_id IN (SELECT edition.id FROM edition WHERE artwork_id=?)`,
    [artworkId],
  );
  sql.checkDelete(res, `Delete burns for work ${artworkId}`);
  [res] = await sql.query(
    'DELETE FROM edition WHERE artwork_id=?',
    [artworkId],
  );
  sql.checkDelete(res, `Delete edition for work ${artworkId}`);
  [res] = await sql.query(
    'DELETE FROM artwork WHERE id=?',
    [artworkId],
  );
  sql.checkDelete(res, `Delete artwork ${artworkId}`);
  logger.debug(`Artwork ${artworkId} deleted.`);
}

export default {
  createArtwork,
  deleteArtwork,
  UndeletableArtworkHasNFTError,
  getArtworkById,
  getArtworkShortByCollector,
  getArtworkShortByCurator,
  getArtworkShortByTag,
  getArtworkShortByArtist,
  getArtworkShortByTerm,
};
