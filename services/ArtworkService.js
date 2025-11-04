import sql from '../utils/db.js';
import NotFoundError from '../utils/NotFoundError.js';
import logger from '../utils/logger.js';
import stringifyWithBI from '../utils/stringify.js';

import { Artwork, ArtworkShort } from '../models/Artwork.js';
import Edition from '../models/Edition.js';
import Burn from '../models/Burn.js';

import sqlSnippet from './SQLSnippet.js';
import idSvc from './IDService.js';
import whitelistSvc from './WhitelistService.js';
import fiatPriceSvc from './FiatPriceService.js';

class ArtworkInfo extends Artwork {
  constructor(artworkToBurnRows, wlEditionArray, rate) {
    super(artworkToBurnRows[0], rate);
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
        const burn = new Burn(row, rate);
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

async function createArtwork(adminWork) {
  const newId = await idSvc.getId('artwork');
  logger.debug(`Creating work with id ${newId}`);
  const insertColumns = ['id', 'name', 'description'];
  const insertValues = [
    newId, adminWork.name, JSON.stringify(adminWork.rawdescription),
  ];
  if (adminWork.timestamp) {
    insertColumns.push('birth');
    insertValues.push(new Date(adminWork.timestamp * 1000));
  }
  if (adminWork.lat) {
    insertColumns.push('latitude', 'longitude');
    insertValues.push(adminWork.lat * 1e7, adminWork.long * 1e7);
  }
  if (adminWork.droptimestamp) {
    insertColumns.push('drop_date');
    insertValues.push(new Date(adminWork.droptimestamp * 1000));
  }
  if (adminWork.revealtimestamp) {
    insertColumns.push('reveal_date');
    insertValues.push(new Date(adminWork.revealtimestamp * 1000));
  }
  if (adminWork.prerevealprice) {
    insertColumns.push('prereveal_wei_price');
    insertValues.push(adminWork.prerevealprice);
  }
  if (adminWork.prerevealeurcentprice) {
    insertColumns.push('prereveal_eur_cent_price');
    insertValues.push(adminWork.prerevealeurcentprice);
  }
  if (adminWork.prerevealrawdescription) {
    insertColumns.push('prereveal_description');
    insertValues.push(JSON.stringify(adminWork.prerevealrawdescription));
  }
  if (adminWork.prerevealshowbaseinfo) {
    insertColumns.push('prereveal_show_base_info');
    insertValues.push(adminWork.prerevealshowbaseinfo === true ? 1 : 0);
  }
  if (adminWork.maxmintperaccount) {
    insertColumns.push('max_mint_per_account');
    insertValues.push(adminWork.maxmintperaccount);
  }
  if (adminWork.contractid) {
    insertColumns.push('contract_id');
    insertValues.push(adminWork.contractid);
  } else if (adminWork.contractaddr) {
    insertColumns.push('contract_id');
    const [[{ id }]] = await sql.query(
      `SELECT id FROM contract WHERE contract_addr=${adminWork.contractaddr}`,
    );
    insertValues.push(id);
  }
  const [res] = await sql.query(
    `INSERT INTO artwork (${insertColumns.join(',')})
     VALUES (${insertColumns.map(() => '?').join(',')})`,
    insertValues,
  );
  sql.checkInsertNoDupResult(
    res,
    `Artwork: ${stringifyWithBI(adminWork)}, ${insertColumns}/${insertValues}`,
  );
  return newId;
}

async function getArtworkById(artworkId, collectorId) {
  //  The a.* allows us to get user_liked if present (collector set)
  // and nothing (undefined) if not.
  const queryArtwork = `SELECT ${sqlSnippet.workEditionBurnFields('a')}
        a.*,
        ( ${sqlSnippet.collectorForBurn} ) collector,
        ( ${sqlSnippet.exclPreviewForEdition} ) previews,
        ( ${sqlSnippet.pendingOwnerForBurn} ) pending_owner_addr,
        ( ${sqlSnippet.hasWhitelistForEdition} ) has_whitelist
      FROM ( SELECT artwork.id, description, prereveal_description,
               artwork.name, latitude, longitude, birth, drop_date, contract_id,
               reveal_date, prereveal_wei_price, prereveal_show_base_info,
               prereveal_eur_cent_price, contract_addr, dns, symbol,
               ${sqlSnippet.likeCount(collectorId)},
               ( ${sqlSnippet.artistsForArtwork} ) artists,
               ( ${sqlSnippet.curatorsForArtwork} ) curators,
               ( ${sqlSnippet.tagsForArtwork} ) tags,
               ( ${sqlSnippet.statsForArtwork} ) stats,
               ( ${sqlSnippet.pendingBurnLeftForArtwork} ) pending_burn_left
             FROM artwork, contract
             WHERE contract.id = artwork.contract_id ) a,
        edition
      LEFT JOIN burn ON burn.edition_id = edition.id
      LEFT JOIN charity ON edition.charity_id = charity.id
      WHERE edition.artwork_id = a.id
      AND a.id=?
      ORDER BY edition_id`;
  logger.debug(`Getting artwork info with ${queryArtwork}`);
  const wlP = whitelistSvc.getWhitelist(artworkId, collectorId);
  const [artworkRows] = await sql.query(queryArtwork, [artworkId]);
  if (artworkRows.length === 0) {
    throw new NotFoundError(`Artwork ${artworkId} not found`);
  }
  const [wlEditionArray, rate] = await Promise.all(
    [wlP, fiatPriceSvc.getRate(artworkRows[0].symbol)],
  );
  return new ArtworkInfo(artworkRows, wlEditionArray, rate);
}

async function getArtworkByEditionId(editionId, collectorId) {
  //  The other implementation option was to change the query to support
  // a different where clause (eg. a.id = (SELECT id FROM artwork WHERE ..)
  //  But the consequence was to wait for its execution before we could get
  // to start the whitelist. So, we decided against it and are increasing
  // latency only of code getting work from editionId, not all code getting
  // work.
  const [rows] = await sql.query(
    'SELECT artwork_id FROM edition WHERE id=?',
    [editionId],
  );
  if (rows.length === 0) {
    throw new NotFoundError(`Edition ${editionId} not found, no work either.`);
  }
  return getArtworkById(rows[0].artwork_id, collectorId);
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
  const rate = rows.length > 0 ? await fiatPriceSvc.getRate(rows[0].symbol) : 0;
  return rows.map((oneRow) => new ArtworkShort(oneRow, rate));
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
  const rate = rows.length > 0 ? await fiatPriceSvc.getRate(rows[0].symbol) : 0;
  return rows.map((oneRow) => new ArtworkShort(oneRow, rate));
}

async function getArtworkShortByTag(tag, dns, userId) {
  const query = `SELECT ${sqlSnippet.shortArtworkFields}
        ${sqlSnippet.likeCount(userId)},
        ${sqlSnippet.inWhitelist(userId)},
        ( ${sqlSnippet.artistsForArtwork} ) artists,
        ( ${sqlSnippet.curatorsForArtwork} ) curators,
        ( ${sqlSnippet.tagsForArtwork} ) tags,
        ( ${sqlSnippet.salesInfoForArtwork} ) sales_info,
        ( ${sqlSnippet.collectorsForArtwork} ) collectors
      FROM artwork, contract, artwork_tag
      WHERE artwork_tag.artwork_id=artwork.id
      AND artwork.contract_id=contract.id
      AND artwork_tag.tag=?
      AND contract.dns=?`;
  logger.debug(`Get list of artworks with tag ${tag}@${dns} with ${query}`);
  const [rows] = await sql.query(query, [tag, dns]);
  const rate = rows.length > 0 ? await fiatPriceSvc.getRate(rows[0].symbol) : 0;
  return rows.map((oneRow) => new ArtworkShort(oneRow, rate));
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
  const rate = rows.length > 0 ? await fiatPriceSvc.getRate(rows[0].symbol) : 0;
  return rows.map((oneRow) => new ArtworkShort(oneRow, rate));
}

async function getArtworkShortByTerm(term, dns, limit, offset) {
  const params = [`%${term}%`];
  const dnsIN = dns.map(() => '?').join(',');
  params.push(dns);
  params.push(limit, offset ?? 0);
  const query = `SELECT ${sqlSnippet.shortArtworkFields}
        ${sqlSnippet.likeCount(null)},
        ( ${sqlSnippet.artistsForArtwork} ) artists,
        ( ${sqlSnippet.curatorsForArtwork} ) curators,
        ( ${sqlSnippet.tagsForArtwork} ) tags,
        ( ${sqlSnippet.salesInfoForArtwork} ) sales_info,
        ( ${sqlSnippet.collectorsForArtwork} ) collectors
      FROM artwork, contract
      WHERE artwork.name LIKE ?
      AND contract_id = contract.id
      AND contract.dns IN (${dnsIN})
      LIMIT ? OFFSET ?`;
  logger.debug(`Get list of artworks by term with ${query} and ${params}`);
  const [rows] = await sql.query(query, params);
  const rate = rows.length > 0 ? await fiatPriceSvc.getRate(rows[0].symbol) : 0;
  return rows.map((oneRow) => new ArtworkShort(oneRow, rate));
}

class UndeletableArtworkHasNFTError extends Error {
  constructor(id) {
    super(`Cannot delete artwork ${id} : it had NFTs minted !!!`);
  }
}

async function deleteArtwork(artworkId) {
  const query = `SELECT 1 FROM edition, burn
        WHERE artwork_id=?
        AND burn.edition_id=edition.id
        AND (nft_id IS NOT NULL OR owner_id IS NOT NULL)
        UNION
        SELECT 2 FROM pending_burn
        WHERE artwork_id=?
        AND (owner_eth_addr IS NOT NULL OR owner_id IS NOT NULL)`;
  const [rows] = await sql.query(query, [artworkId, artworkId]);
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
    'DELETE FROM pending_burn WHERE artwork_id=?',
    [artworkId],
  );
  sql.checkDelete(res, `Delete pending burns for work ${artworkId}`);
  [res] = await sql.query(
    'DELETE FROM artwork WHERE id=?',
    [artworkId],
  );
  sql.checkDelete(res, `Delete artwork ${artworkId}`);
  logger.debug(`Artwork ${artworkId} deleted.`);
}

class AdminWork {
  constructor(row) {
    this.id = row.work_id;
    this.name = row.work_name;
    this.rawdescription = JSON.parse(row.description);
    this.prerevealrawdescription = JSON.parse(row.prereveal_description);
    this.lat = row.latitude / 10000000;
    this.long = row.longitude / 10000000;
    if (row.birth) {
      this.timestamp = row.birth.getTime() / 1000;
    }
    if (row.drop_date) {
      this.droptimestamp = row.drop_date.getTime() / 1000;
    }
    this.dns = row.dns;
    this.contractaddr = `0x${row.contract_addr.toString('hex')}`;
    if (row.reveal_date) {
      this.revealtimestamp = row.reveal_date.getTime() / 1000;
      this.prerevealprice = row.prereveal_wei_price;
      this.prerevealeurcentprice = row.prereveal_eur_cent_price;
      this.prerevealshowbaseinfo = row.prereveal_show_base_info === 1;
    }
  }
}

async function getAdminWork(workId) {
  const query = `SELECT artwork.id work_id, artwork.name work_name, description,
                        latitude, longitude, reveal_date, prereveal_wei_price,
                        prereveal_eur_cent_price, prereveal_description,
                        prereveal_show_base_info,
                        birth, drop_date, dns, contract_addr
                 FROM artwork, contract
                 WHERE contract.id=contract_id AND artwork.id=?`;
  const [rows] = await sql.query(query, [workId]);
  if (rows.length === 0) {
    throw new NotFoundError(`Work ${workId} not found`);
  }
  return new AdminWork(rows[0]);
}

async function updateAdminWork(workId, adminWork) {
  const setColumns = [];
  const setValues = [];
  if (adminWork.name) {
    setColumns.push('name');
    setValues.push(adminWork.name);
  }
  if (adminWork.rawdescription) {
    setColumns.push('description');
    setValues.push(JSON.stringify(adminWork.rawdescription));
  }
  if (adminWork.prerevealrawdescription !== undefined) {
    setColumns.push('prereveal_description');
    setValues.push(JSON.stringify(adminWork.prerevealrawdescription));
  }
  if (adminWork.lat !== undefined) {
    setColumns.push('latitude');
    setValues.push(adminWork.lat * 1e7);
  }
  if (adminWork.long !== undefined) {
    setColumns.push('longitude');
    setValues.push(adminWork.long * 1e7);
  }
  if (adminWork.timestamp) {
    setColumns.push('birth');
    setValues.push(new Date(adminWork.timestamp * 1000));
  }
  if (adminWork.droptimestamp !== undefined) {
    setColumns.push('drop_date');
    setValues.push(new Date(adminWork.droptimestamp * 1000));
  }
  if (adminWork.revealtimestamp !== undefined) {
    setColumns.push('reveal_date');
    setValues.push(new Date(adminWork.revealtimestamp * 1000));
  }
  if (adminWork.prerevealprice !== undefined) {
    setColumns.push('prereveal_wei_price');
    setValues.push(adminWork.prerevealprice);
  }
  if (adminWork.prerevealeurcentprice !== undefined) {
    setColumns.push('prereveal_eur_cent_price');
    setValues.push(adminWork.prerevealeurcentprice);
  }
  if (adminWork.prerevealshowbaseinfo !== undefined) {
    setColumns.push('prereveal_show_base_info');
    setValues.push(adminWork.prerevealshowbaseinfo === true ? 1 : 0);
  }
  if (adminWork.maxmintperaccount !== undefined) {
    setColumns.push('max_mint_per_account');
    setValues.push(adminWork.maxmintperaccount);
  }
  const setClause = setColumns.map((c) => `${c}=?`).join(',');

  const query = `UPDATE artwork SET ${setClause} WHERE id=?`;
  const params = [...setValues, workId];
  logger.debug(`Update work with "${query}" and ${params}`);
  const [res] = await sql.query(query, params);
  sql.checkUpdateResult(
    res,
    `Update work ${workId} with ${stringifyWithBI(adminWork)}`,
  );
  return getAdminWork(workId);
}

/**
 *  Does nothing if already an artist for this work.
 *  Throws NotFoundError if one of the ids does not exist.
 */
async function addArtist(workId, artistId) {
  try {
    const [res] = await sql.query(
      'INSERT INTO creator (artwork_id, artist_id) VALUES (?, ?)',
      [workId, artistId],
    );
    sql.checkInsertNoDupResult(res, `new creator ${artistId} for ${workId}`);
    logger.debug(`added artist ${artistId} to work ${workId}`);
  } catch (err) {
    //  Duuplicate entry is fine: artist already present : keep it.
    if (err.message.startsWith('Duplicate entry')) {
      logger.warn(`${artistId} is already createor of ${workId}`);
    } else if (err.message.match(/foreign key constraint fails.*artist_id/)) {
      throw new NotFoundError(`No artist ${artistId}`);
    } else if (err.message.match(/foreign key constraint fails.*artwork_id/)) {
      throw new NotFoundError(`No work ${workId}`);
    } else {
      throw err;
    }
  }
}

export default {
  createArtwork,
  deleteArtwork,
  UndeletableArtworkHasNFTError,
  getArtworkById,
  getArtworkByEditionId,
  getArtworkShortByCollector,
  getArtworkShortByCurator,
  getArtworkShortByTag,
  getArtworkShortByArtist,
  getArtworkShortByTerm,
  getAdminWork,
  updateAdminWork,
  addArtist,
};
