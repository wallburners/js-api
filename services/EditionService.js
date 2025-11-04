import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import NotFoundError from '../utils/NotFoundError.js';

import { Artwork } from '../models/Artwork.js';
import Edition from '../models/Edition.js';
import Burn from '../models/Burn.js';

import idSvc from './IDService.js';
import whitelistSvc from './WhitelistService.js';
import fiatPriceSvc from './FiatPriceService.js';
import sqlSnippet from './SQLSnippet.js';

class EditionInfo extends Artwork {
  constructor(rows, wlEditionArray, rate) {
    super(rows[0], rate);
    const edition = new Edition(rows[0]);
    this.editions = [edition];
    edition.burns = [];
    edition.total = 0;
    edition.left = 0;
    rows.forEach((row) => {
      if (row.rank !== null) {
        const burn = new Burn(row, rate);
        edition.total += 1;
        if (row.wei_price !== null) {
          edition.left += 1;
        }
        edition.burns.push(burn);
      }
    });
    edition.setRareness();
    this.applyWhitelist(wlEditionArray);
    this.setPriceTags();
  }
}

async function getContractIdForEdition(editionId) {
  const [rows] = await sql.query(
    `SELECT contract_id FROM edition, artwork
     WHERE edition.artwork_id=artwork.id AND edition.id=?`,
    [editionId],
  );
  if (rows.length === 0) {
    throw new NotFoundError(`No smart contract for edition ${editionId}`);
  }
  return rows[0].contract_id;
}

async function getEditionInfo(editionId, collectorId) {
  const query = `SELECT ${sqlSnippet.workEditionBurnFields('artwork')}
        ${sqlSnippet.likeCount(collectorId)},
        ( ${sqlSnippet.artistsForArtwork} ) artists,
        ( ${sqlSnippet.curatorsForArtwork} ) curators,
        ( ${sqlSnippet.tagsForArtwork} ) tags,
        ( ${sqlSnippet.statsForArtwork} ) stats,
        ( ${sqlSnippet.exclPreviewForEdition} ) previews,
        ( ${sqlSnippet.collectorForBurn} ) collector,
        ( ${sqlSnippet.pendingOwnerForBurn} ) pending_owner_addr,
        ( ${sqlSnippet.pendingBurnLeftForArtwork} ) pending_burn_left,
        ( ${sqlSnippet.hasWhitelistForEdition} ) has_whitelist
      FROM contract, artwork, edition
      LEFT JOIN charity ON edition.charity_id = charity.id
      LEFT JOIN burn ON burn.edition_id = edition.id
      WHERE edition.artwork_id = artwork.id
      AND contract.id = artwork.contract_id
      AND edition.id=?
      ORDER BY rank`;
  logger.debug(`Getting edition info with ${query}`);
  const [rows] = await sql.query(query, [editionId]);
  if (rows.length === 0) {
    throw new NotFoundError(`Edition ${editionId} not found`);
  }
  const wlEditionArray = await whitelistSvc.getWhitelist(
    rows[0].artwork_id,
    collectorId,
  );
  const rate = await fiatPriceSvc.getRate(rows[0].symbol);
  return new EditionInfo(rows, wlEditionArray, rate);
}

async function createEdition(createParam) {
  const newId = await idSvc.getId('edition');
  logger.debug(`Creating edition with id ${newId}`);
  const columns = ['id', 'artwork_id', 'description'];
  const values = [
    newId,
    createParam.artworkId,
    JSON.stringify(createParam.description),
  ];
  if (createParam.infinitesupplyprice) {
    columns.push('infinite_supply_wei_price');
    values.push(createParam.infinitesupplyprice);
  }
  if (createParam.infinitesupplyeurcentprice) {
    columns.push('infinite_supply_eur_cent_price');
    values.push(createParam.infinitesupplyeurcentprice);
  }
  const [res] = await sql.query(
    `INSERT INTO edition (${columns.join(', ')})
        VALUES (${columns.map(() => '?').join(', ')})`,
    values,
  );
  sql.checkInsertNoDupResult(
    res,
    `edition ${newId} : ${createParam.artworkId}, ${createParam}`,
  );
  return newId;
}

async function setImgIsProfilePic(editionId, value) {
  const [res] = await sql.query(
    'UPDATE edition SET img_is_profile_pic=? WHERE id=?',
    [value === true ? 1 : 0, editionId],
  );
  sql.checkUpdateResult(
    res,
    `Setting edition ${editionId} img_is_profile_pic with ${value}`,
  );
  if (res.affectedRows === 0) {
    throw new NotFoundError(`No edition ${editionId}`);
  }
}

export default {
  createEdition,
  getEditionInfo,
  getContractIdForEdition,
  setImgIsProfilePic,
};
