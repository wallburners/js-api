import sql from '../utils/db.js';
import web3 from '../utils/web3.js';
import logger from '../utils/logger.js';

import NotFoundError from '../utils/NotFoundError.js';
import TechnicalError from '../utils/TechnicalError.js';

import { Artwork, ArtworkShort } from '../models/Artwork.js';
import Edition from '../models/Edition.js';
import Burn from '../models/Burn.js';
import Rareness from '../models/Rareness.js';

import sqlSnippet from './SQLSnippet.js';
import assetSvc from './AssetService.js';
import imgSvc from './ImgService.js';
import contractSvc from './ContractService.js';

class BurnInfo extends Artwork {
  constructor(burnRow) {
    super(burnRow);
    const edition = new Edition(burnRow);
    const burn = new Burn(burnRow);
    edition.burns = [burn];
    this.editions = [edition];
    this.setPriceTags();
  }
}

class NotOwnerError extends Error {}

class NotOnSaleError extends Error {}

function queryBurn(collectorId) {
  return `SELECT ${sqlSnippet.workEditionBurnFields('artwork')}
      ${sqlSnippet.likeCount(collectorId)},
      (SELECT count(*) FROM burn b1
       WHERE b1.edition_id=burn.edition_id) total,
      (SELECT count(*) FROM burn b2
       WHERE b2.edition_id=burn.edition_id
       AND b2.wei_price IS NOT NULL) burnleft,
      ( ${sqlSnippet.artistsForArtwork} ) artists,
      ( ${sqlSnippet.curatorsForArtwork} ) curators,
      ( ${sqlSnippet.tagsForArtwork} ) tags,
      ( ${sqlSnippet.statsForArtwork} ) stats,
      ( ${sqlSnippet.collectorForBurn} ) collector,
      ( ${sqlSnippet.pendingOwnerForBurn} ) pending_owner_addr,
      ( ${sqlSnippet.pendingBurnLeftForArtwork} ) pending_burn_left
    FROM contract, burn, artwork, edition
    LEFT JOIN charity ON edition.charity_id = charity.id
    WHERE burn.edition_id=edition.id
    AND contract.id = artwork.contract_id
    AND edition.artwork_id = artwork.id`;
}

async function getBurnInfo(editionId, rank, collectorId) {
  const query = `${queryBurn(collectorId)}
      AND burn.edition_id=?
      AND burn.rank=?`;
  logger.debug(`Getting burn info with ${query}`);
  const [burnRows] = await sql.query(query, [editionId, rank]);
  if (burnRows.length === 1) {
    const b = new BurnInfo(burnRows[0]);
    return b;
  }
  throw new NotFoundError(`Burn ${editionId}/${rank} not found`);
}

async function getBurnInfoByContractAndNFT(contractAddr, nftId, collectorId) {
  const query = `${queryBurn(collectorId)}
      AND burn.contract_id=( SELECT id FROM contract
                             WHERE contract_addr=${contractAddr} )
      AND burn.nft_id=${nftId}`;
  logger.debug(`Getting burn info with ${query}`);
  const [burnRows] = await sql.query(query);
  if (burnRows.length === 1) {
    const b = new BurnInfo(burnRows[0]);
    return b;
  }
  throw new NotFoundError(`Burn ${contractAddr}/${nftId} not found`);
}

/**
 *  Gets the ID of the collector corresponding to ownerAddr for ownership
 * of NFTs from contractId.
 *  Returns undefined if there is no such collector (not registered yet).
 */
async function getIdOfOwner(contractId, ownerAddr) {
  // Not using collectorSvc to avoid a circular import
  const [rows] = await sql.query(
    `SELECT collector.id FROM collector, contract
     WHERE eth_addr=${ownerAddr}
     AND collector.dns=contract.dns
     AND contract.id=?`,
    [contractId],
  );
  if (rows.length === 0) {
    return undefined;
  }
  return rows[0].id;
}

/**
 *  Gets the type of burn (pending or normal) from nftId and contractId.
 *  Returns undefined if there is no such burn.
 */
async function getTypeOfBurnWithInfo(contractId, nftId) {
  const [rows] = await sql.query(
    `SELECT 'pending' type, null edition_id, null rank FROM pending_burn
     WHERE nft_id=${nftId}
     AND contract_id=?
     UNION
     SELECT 'normal' type, edition_id, rank FROM burn
     WHERE nft_id=${nftId}
     AND contract_id=?`,
    [contractId, contractId],
  );
  if (rows.length === 0) {
    return undefined;
  }
  return {
    type: rows[0].type,
    editionId: rows[0].edition_id,
    rank: rows[0].rank,
  };
}

async function setOwner(contractId, nftId, ownerAddr) {
  const [ownerId, burnInfo] = await Promise.all([
    getIdOfOwner(contractId, ownerAddr),
    getTypeOfBurnWithInfo(contractId, nftId),
  ]);
  if (burnInfo === undefined) {
    throw new NotFoundError(`No (pending_)burn for ${contractId}/${nftId}`);
  }
  const dbOwnerId = ownerId ?? null;
  // nft_id is binary. parameters on query don't work with this.
  if (burnInfo.type === 'normal') {
    const updateBurn = `UPDATE burn
                        SET wei_price=NULL, owner_id=?
                        WHERE nft_id=${nftId}
                        AND contract_id=?`;
    logger.debug(
      `Setting burn owner with ${updateBurn}, o=${dbOwnerId}, c=${contractId}`,
    );
    const [res] = await sql.query(updateBurn, [dbOwnerId, contractId]);
    sql.checkUpdateResult(
      res,
      `set owner ${ownerAddr}=${dbOwnerId} for burn ${contractId}/${nftId}`,
    );
    if (ownerId === undefined) {
      const queryPO = `INSERT INTO pending_owner (edition_id, rank, eth_addr)
                       VALUES (?, ?, ${ownerAddr})
                       ON DUPLICATE KEY UPDATE eth_addr=${ownerAddr}`;
      logger.debug(
        `New pending owner for ${contractId}/${nftId} with ${queryPO}`,
      );
      const { editionId, rank } = burnInfo;
      const [resPO] = await sql.query(queryPO, [editionId, rank]);
      sql.checkInsertDupResult(
        resPO,
        `insert pending owner ${ownerAddr} for ${editionId}/${rank}`,
      );
    }
  } else if (burnInfo.type === 'pending') {
    const updatePendingBurn = `UPDATE pending_burn
                               SET owner_eth_addr=${ownerAddr}, owner_id=?
                               WHERE nft_id=${nftId}
                               AND contract_id=?`;
    logger.debug(
      `Setting pending_burn owner with ${updatePendingBurn}, o=${dbOwnerId}, c=${contractId}`,
    );
    const [res] = await sql.query(updatePendingBurn, [ownerId, contractId]);
    sql.checkUpdateResult(
      res,
      `set owner ${ownerAddr}=${ownerId} for pending_burn ${contractId}/${nftId}`,
    );
  } else {
    logger.warn(`Unknown burn type ${burnInfo.type} when setting owner`);
  }
}

async function applyPendingOwnership(collectorId) {
  const [rows] = await sql.query(
    `SELECT burn.edition_id, burn.rank
     FROM pending_owner, burn, contract, collector
     WHERE collector.id = ?
     AND contract.dns=collector.dns
     AND burn.contract_id=contract.id
     AND pending_owner.edition_id=burn.edition_id
     AND pending_owner.rank=burn.rank
     AND collector.eth_addr=pending_owner.eth_addr`,
    [collectorId],
  );
  if (rows.length === 0) {
    logger.debug(`No pending ownership to apply to collector ${collectorId}`);
    return;
  }
  const inClause = rows.map((r) => `(${r.edition_id}, ${r.rank})`).join(',');
  const updateBurn = `UPDATE burn
                      SET owner_id=?
                      WHERE (edition_id, rank) IN
                      ( ${inClause} )`;
  logger.debug(`Setting burn owner with ${updateBurn}, c=${collectorId}`);
  await sql.query(updateBurn, [collectorId]);
  const queryCleanPO = `DELETE FROM pending_owner
                        WHERE (edition_id, rank) IN ( ${inClause} )`;
  await sql.query(queryCleanPO);
}

async function setBurnImageIfNeeded(affectedRows, editionId, rank) {
  if (affectedRows !== 1) {
    logger.debug(`No burn INSERTED, no image to set for ${editionId}/${rank}`);
  } else {
    const { dns } = await contractSvc.getContractByEdition(editionId);
    try {
      await imgSvc.buildImgForNewBurn(editionId, rank, dns);
    } catch (err) {
      if (err instanceof imgSvc.NoImgForEditionError) {
        logger.error(err.message);
      } else {
        throw err;
      }
    }
  }
}

async function createOrUpdateBurn(contractId, burnId, editionId, rank) {
  const query = `INSERT INTO burn (contract_id, nft_id, edition_id, rank)
                 VALUES (?, ${burnId}, ?, ?)
                 ON DUPLICATE KEY UPDATE nft_id=${burnId}, contract_id=?`;
  logger.debug(`Creating burn with ${query}`);
  const [res] = await sql.query(
    query,
    [contractId, editionId, rank, contractId],
  );
  sql.checkInsertDupResult(res, `create burn ${burnId}`);
  await setBurnImageIfNeeded(res.affectedRows, editionId, rank);
}

async function createBurn(editionId) {
  const [rows] = await sql.query(
    'SELECT IFNULL(MAX(rank), 0) + 1 rank FROM burn WHERE edition_id=?',
    [editionId],
  );
  if (rows.length === 0) {
    throw new TechnicalError(`Unable to assign new rank to ${editionId}`);
  } else if (rows.length > 1) {
    logger.error(`Too many ranks : ${JSON.stringify(rows)}. Use first.`);
  }
  const newRank = parseInt(rows[0].rank, 10);
  const query = `INSERT INTO burn (edition_id, rank)
                 VALUES (?, ?)`;
  logger.debug(`Creating burn with ${query}, ${editionId}/${newRank}`);
  const [res] = await sql.query(query, [editionId, newRank]);
  sql.checkInsertNoDupResult(res, `create burn ${editionId}/${newRank}`);
  await setBurnImageIfNeeded(res.affectedRows, editionId, newRank);
  return newRank;
}

async function getOwnerByContractAndNFT(contractAddr, nftId) {
  const query = `SELECT owner_id FROM burn, contract
                 WHERE nft_id=${nftId}
                 AND contract_id=contract.id
                 AND contract.contract_addr=${contractAddr}`;
  logger.debug(`Getting burn owner with ${query}`);
  const [rows] = await sql.query(query);
  if (rows.length === 0) {
    throw new NotFoundError(`No burn found for ${contractAddr}/${nftId}`);
  } else if (rows.length !== 1) {
    logger.error(`Too many burns for ${contractAddr}/${nftId}. Using 1st`);
  }
  return rows[0].owner_id;
}

async function getOwnerAndPrice(editionId, rank) {
  const query = `SELECT owner_id, wei_price
                 FROM burn WHERE edition_id=? AND rank=?`;
  logger.debug(`Getting burn owner and price with ${query}`);
  const [rows] = await sql.query(query, [editionId, rank]);
  if (rows.length === 0) {
    throw new NotFoundError(`No burn found for ${editionId}/${rank}`);
  } else if (rows.length !== 1) {
    logger.error(`Found too many burns for ${editionId}/${rank}. Using first`);
  }
  const res = { price: rows[0].wei_price, ownerId: rows[0].owner_id };
  if (rows[0].owner_id === null) {
    const [po] = await sql.query(
      'SELECT eth_addr FROM pending_owner WHERE edition_id=? AND rank=?',
      [editionId, rank],
    );
    if (po.length > 0) {
      res.pendingOwner = `0x${po[0].eth_addr.toString('hex')}`;
    }
  }
  return res;
}

async function getOwnerByEditionAndRank(editionId, rank) {
  const { ownerId } = await getOwnerAndPrice(editionId, rank);
  return ownerId;
}

async function setPrice(editionId, rank, salePrice) {
  const query = 'UPDATE burn SET wei_price=? WHERE edition_id=? AND rank=?';
  logger.debug(`Setting burn price with ${query}
                and values : ${salePrice}, ${editionId}, ${rank}`);
  const [res] = await sql.query(query, [salePrice, editionId, rank]);
  sql.checkUpdateResult(res, `set price ${salePrice} to ${editionId}/${rank}`);
}

async function onSale(editionId, rank, salePrice, userId) {
  const { ownerId, pendingOwner } = await getOwnerAndPrice(editionId, rank);
  if (ownerId !== userId || (userId === null && pendingOwner !== undefined)) {
    throw new NotOwnerError(`${userId} does not own ${editionId}/${rank}`);
  }
  await setPrice(editionId, rank, salePrice);
  const { price } = await getOwnerAndPrice(editionId, rank);
  return price;
}

async function stopSale(editionId, rank, userId) {
  const { price, ownerId, pendingOwner } = await getOwnerAndPrice(
    editionId,
    rank,
  );
  if (ownerId !== userId || (userId === null && pendingOwner !== undefined)) {
    throw new NotOwnerError(`${userId} does not own ${editionId}/${rank}`);
  }
  if (price === null) {
    throw new NotOnSaleError(`${editionId}/${rank} is not on sale`);
  }
  await setPrice(editionId, rank, null);
}

async function setShowOwner(editionId, rank, userId, showOwner) {
  const ownerId = await getOwnerByEditionAndRank(editionId, rank);
  if (ownerId !== userId) {
    throw new NotOwnerError(
      `ShowOwner : ${userId} does not own ${editionId}/${rank}.`,
    );
  }
  const [res] = await sql.query(
    'UPDATE burn SET show_owner=? WHERE edition_id=? AND rank=?',
    [showOwner, editionId, rank],
  );
  sql.checkUpdateResult(
    res,
    `set showowner ${showOwner} on ${editionId}/${rank}`,
  );
  const [rows] = await sql.query(
    'SELECT show_owner FROM burn WHERE edition_id=? AND rank=?',
    [editionId, rank],
  );
  if (rows.length === 0) {
    logger.error(`Cannot get showOwner for ${editionId}/${rank}`);
    throw new NotFoundError(
      `No burn after vis update for ${editionId}/${rank}`,
    );
  }
  if (rows.length > 1) {
    logger.error(
      `More than one showOwner for ${editionId}/${rank}. Using first.`,
    );
  }
  // Transform to boolean
  return rows[0].show_owner === 1;
}

class MyBurnInfo extends ArtworkShort {
  constructor(row) {
    super(row);
    //  DEPRECATED - kill @ 3.0.0
    const edition = {};
    const burn = {};
    this.contractaddr = `0x${row.contract_addr.toString('hex')}`;
    burn.contractaddr = this.contractaddr;
    if (row.nft_id !== null) {
      this.nftid = Burn.toBurnId(row.nft_id);
      burn.tokenId = this.nftid;
      burn.id = this.nftid;
    }
    if (row.wei_price) {
      this.status = 'for-sale';
      this.price = row.wei_price;
      burn.price = this.price;
    } else {
      this.status = 'not-for-sale';
    }
    burn.status = this.status;
    if (row.putonsale_date) {
      this.putonsaletimestamp = row.putonsale_date.getTime() / 1000;
      burn.putonsaletimestamp = this.putonsaletimestamp;
    }
    if (row.rank) {
      this.rank = row.rank;
      burn.rank = this.rank;
    }
    this.showowner = (row.show_owner === 1);
    burn.showowner = this.showowner;
    if (row.device_name) {
      this.devicename = row.device_name;
      burn.devicename = this.devicename;
    }
    if (row.last_purchase_price) {
      this.purchaseprice = row.last_purchase_price;
      burn.purchaseprice = this.purchaseprice;
    }
    if (row.eur_cent_price) {
      this.invoiceurl = assetSvc.invoice(
        `0x${row.transaction_hash.toString('hex')}`,
        row.dns,
      );
      burn.invoiceurl = this.invoiceurl;
    }
    if (row.signed_copy_tx_hash) {
      this.signedcopytxhash = `0x${row.signed_copy_tx_hash.toString('hex')}`;
      burn.signedcopytxhash = this.signedcopytxhash;
    }
    if (row.edition_id) {
      this.editionid = row.edition_id.toString();
      this.img = imgSvc.editionImg(this.editionid, row.dns);
      edition.id = this.editionid;
    } else {
      this.img = imgSvc.unrevealedWorkListImg(this.id, row.dns);
      edition.id = '00';
    }
    edition.img = this.img;
    edition.burns = [burn];
    this.editions = [edition];
  }
}

async function getMyBurns(collectorId) {
  // As long as I am the owner, the last purchase is mine.
  const queryB = `SELECT artwork_id, artwork.name artwork_name,
        latitude, longitude, birth, edition_id, drop_date, dns,
        contract_addr, nft_id, rank, wei_price, show_owner,
        ( SELECT wei_price FROM burn_purchase
          WHERE burn_purchase.nft_id=burn.nft_id
          AND burn.contract_id=burn.contract_id
          ORDER BY transaction_date DESC LIMIT 1) last_purchase_price,
        ( SELECT transaction_hash FROM burn_purchase
          WHERE burn_purchase.nft_id=burn.nft_id
          AND burn.contract_id=burn.contract_id
          ORDER BY transaction_date DESC LIMIT 1) transaction_hash,
        ( SELECT eur_cent_price FROM burn_purchase
          WHERE burn_purchase.nft_id=burn.nft_id
          AND burn.contract_id=burn.contract_id
          ORDER BY transaction_date DESC LIMIT 1) eur_cent_price,
        ( SELECT tx_hash FROM signed_copy
          WHERE signed_copy.nft_id=burn.nft_id
          AND burn.contract_id=burn.contract_id
          AND (status <> 'delivered' OR created > NOW() + INTERVAL 1 MONTH)
          AND collector_id=burn.owner_id
          ORDER BY created DESC LIMIT 1) signed_copy_tx_hash,
         putonsale_date, device_name,
        ( ${sqlSnippet.artistsForArtwork} ) artists
      FROM contract, artwork, burn, edition
      WHERE burn.edition_id=edition.id
      AND edition.artwork_id = artwork.id
      AND artwork.contract_id = contract.id
      AND burn.owner_id=?`;
  const queryPB = `SELECT artwork_id, artwork.name artwork_name,
        latitude, longitude, birth, drop_date, reveal_date,
        prereveal_wei_price, dns,
        contract_addr, nft_id, show_owner,
        ( SELECT wei_price FROM burn_purchase
          WHERE burn_purchase.nft_id=pending_burn.nft_id
          AND pending_burn.contract_id=pending_burn.contract_id
          ORDER BY transaction_date DESC LIMIT 1) last_purchase_price,
        ( SELECT transaction_hash FROM burn_purchase
          WHERE burn_purchase.nft_id=pending_burn.nft_id
          AND pending_burn.contract_id=pending_burn.contract_id
          ORDER BY transaction_date DESC LIMIT 1) transaction_hash,
        ( SELECT eur_cent_price FROM burn_purchase
          WHERE burn_purchase.nft_id=pending_burn.nft_id
          AND pending_burn.contract_id=pending_burn.contract_id
          ORDER BY transaction_date DESC LIMIT 1) eur_cent_price,
        ( ${sqlSnippet.artistsForArtwork} ) artists
      FROM contract, artwork, pending_burn
      WHERE pending_burn.artwork_id = artwork.id
      AND artwork.contract_id = contract.id
      AND pending_burn.owner_id=?`;
  logger.debug(
    `Get list of burns owned by ${collectorId} with:
    ${queryB}
    and
    ${queryPB}`,
  );
  const promiseB = sql.query(queryB, [collectorId]);
  const promisePB = sql.query(queryPB, [collectorId]);
  const [rowsB] = await promiseB;
  const [rowsPB] = await promisePB;
  return [...rowsB, ...rowsPB].map((oneRow) => new MyBurnInfo(oneRow));
}

class NFTExistsError extends Error {}
class RarenessChangeError extends Error {}

async function deleteBurn(editionId, rank) {
  const query = 'SELECT nft_id FROM burn WHERE edition_id=? AND rank=?';
  const [rows] = await sql.query(query, [editionId, rank]);
  if (rows.length === 0) {
    throw new NotFoundError(`No burn for ${editionId}/${rank}: cannot delete.`);
  }
  const [burn] = rows;
  if (burn.nft_id !== null) {
    throw new NFTExistsError(`NFT for ${editionId}/${rank}: cannot delete.`);
  }
  const currentRareness = new Rareness(rank);
  const futureRareness = new Rareness(rank - 1);
  if (currentRareness.rarenesscode !== futureRareness.rarenesscode) {
    throw new RarenessChangeError(
      `Deleting ${editionId}/${rank} would change rareness!`,
    );
  }
  const [res] = await sql.query(
    'DELETE FROM burn WHERE edition_id=? AND rank=?',
    [editionId, rank],
  );
  sql.checkDelete(res, `Delete burn ${editionId}/${rank}`);
  await assetSvc.deleteBurnImgAndAsset(editionId, rank);
}

async function getContractAndNFT(editionId, rank) {
  const query = `SELECT contract_id, contract_addr, nft_id
                 FROM burn LEFT JOIN contract ON contract_id=contract.id
                 WHERE burn.edition_id=?
                 AND burn.rank=?`;
  const [rows] = await sql.query(query, [editionId, rank]);
  if (rows.length === 1) {
    if (rows[0].nft_id === null) {
      // Not minted
      return {};
    }
    return {
      contractid: rows[0].contract_id,
      contractaddr: `0x${rows[0].contract_addr.toString('hex')}`,
      tokenid: `0x${rows[0].nft_id.toString('hex')}`,
    };
  }
  throw new NotFoundError(`Burn ${editionId}/${rank} not found`);
}

async function getERC721Meta(contractName, nftId) {
  const name = contractName ?? (await contractSvc.getWBRContract()).name;
  const queryB = `SELECT artwork.name artwork_name, artwork_id,
                         edition_id, rank,
                         artwork.description artwork_description,
                         contract.dns,
                         ( ${sqlSnippet.artistsForArtwork} ) artists
                  FROM burn, edition, artwork, contract
                  WHERE burn.edition_id=edition.id
                  AND artwork_id=artwork.id
                  AND burn.contract_id=contract.id
                  AND nft_id=${nftId}
                  AND contract.name=?`;
  // No edition, no edition_id and rank becomes artwork_rank
  const queryPB = `SELECT artwork.name artwork_name, artwork_id,
                         artwork.description artwork_description,
                         artwork_rank, contract.dns,
                         ( ${sqlSnippet.artistsForArtwork} ) artists
                  FROM pending_burn, artwork, contract
                  WHERE pending_burn.artwork_id=artwork.id
                  AND pending_burn.contract_id=contract.id
                  AND nft_id=${nftId}
                  AND contract.name=?`;
  const promiseB = sql.query(queryB, [name]);
  const promisePB = sql.query(queryPB, [name]);
  const [rowsB] = await promiseB;
  const [rowsPB] = await promisePB;
  const rows = rowsB.length === 0 ? rowsPB : rowsB;
  if (rows.length === 0) {
    throw new NotFoundError(`No meta for NFT ${name}/${nftId}`);
  }
  const artists = rows[0].artists === null ? ''
    : JSON.parse(rows[0].artists).map((a) => a.name).join(', ');
  const byArtists = `${artists.length > 0 ? ' by ' : ''}${artists}`;
  const [{
    artwork_id: workId,
    artwork_name: workName,
    artwork_description: workDesc,
    dns,
    edition_id: editionId,
    rank,
    artwork_rank: workRank,
  }] = rows;
  const extURL = editionId ? `https://${dns}/edition/${editionId}`
    : `https://${dns}/work/${workId}`;
  const rankText = rank ? ` - ${rank}` : '';
  return {
    name: `${workName}${byArtists}${rankText}`,
    description: JSON.parse(workDesc),
    image: editionId ? imgSvc.burnImg(editionId, rank, dns)
      : imgSvc.unrevealedBurnImg(workId, workRank, dns),
    external_url: extURL,
    attributes: [
      { trait_type: 'Artists', value: artists },
    ],
  };
}

async function createBurnOnMint(contractId, nftId, ownerAddr) {
  const contract = await contractSvc.getContractById(contractId);
  if (contract.type === 'ERC721') {
    logger.debug(`Create burn on mint for ERC721 ${contractId}/${nftId}`);
    const [burnRows] = await sql.query(
      `SELECT edition_id, rank FROM burn
       WHERE nft_id=${nftId} AND contract_id=?`,
      [contractId],
    );
    if (burnRows.length > 0) {
      logger.info(`Burn ${contractId}/${nftId} for ERC721 already exists`);
      await setOwner(contractId, nftId, ownerAddr, contract.dns);
    } else {
      logger.info(`Creating pending burn for ERC721:${contractId}/${nftId}`);
      const ownerId = await getIdOfOwner(contractId, ownerAddr);
      const valuesClause = ['?', nftId, ownerAddr];
      const boundParams = [contractId];
      const dupKeyClause = [`owner_eth_addr=${ownerAddr}`];
      if (ownerId) {
        valuesClause.push('?');
        dupKeyClause.push('owner_id=?');
        boundParams.push(ownerId).push(ownerId);
      }
      const query = `INSERT INTO pending_burn
                     (contract_id, nft_id, owner_eth_addr)
                     VALUES (${valuesClause.join(',')})
                     ON DUPLICATE KEY UPDATE ${dupKeyClause.join(',')}`;
      logger.debug(`Upsert pending burn with:${query} [${boundParams}]`);
      const [res] = await sql.query(query, boundParams);
      sql.checkInsertDupResult(
        res,
        `create pending burn ${contractId}/${nftId} owned by ${ownerAddr}`,
      );
    }
  } else {
    // For our smart contracts, editionId and rank are in the nftId.
    const { editionId, rank } = Burn.fromBurnId(nftId);
    if (editionId === '0') {
      logger.info(
        `Update pending burn owner (${ownerAddr}) for ${contractId}/${nftId}`,
      );
      const ownerId = await getIdOfOwner(contractId, ownerAddr);
      const boundParams = [];
      const setClause = [`owner_eth_addr=${ownerAddr}`];
      if (ownerId) {
        setClause.push('owner_id=?');
        boundParams.push(ownerId);
      }
      boundParams.push(contractId);
      const query = `UPDATE pending_burn
                     SET ${setClause.join(',')}
                     WHERE contract_id=? AND nft_id=${nftId}`;
      logger.debug(`Update pending burn with:${query} [${boundParams}]`);
      const [res] = await sql.query(query, boundParams);
      sql.checkUpdateResult(
        res,
        `upd pending burn ${contractId}/${nftId} owner ${ownerAddr}=${ownerId}`,
      );
    } else {
      await createOrUpdateBurn(contractId, nftId, editionId, rank);
      await setOwner(contractId, nftId, ownerAddr, contract.dns);
    }
  }
}

async function createUnrevealedBurn(contractId, workId) {
  const firstNFTWithEdition = Burn.toBurnId(1, 0);
  const maxNFTPromise = sql.query(
    `SELECT max(nft_id) maxNFTId
     FROM ( SELECT nft_id FROM burn WHERE contract_id=?
            AND nft_id < ${firstNFTWithEdition}
            UNION
            SELECT nft_id FROM pending_burn WHERE contract_id=?
            AND nft_id < ${firstNFTWithEdition} ) trial`,
    [contractId, contractId],
  );
  const [[{ maxWorkRank }]] = await sql.query(
    `SELECT max(artwork_rank) maxWorkRank
     FROM pending_burn WHERE artwork_id=?`,
    [workId],
  );
  const [[{ maxNFTId }]] = await maxNFTPromise;
  let nftId;
  if (maxNFTId === null) {
    nftId = web3.utils.padLeft('0x1', 64);
  } else {
    const newId = web3.utils.toBN(`0x${maxNFTId.toString('hex')}`);
    newId.iaddn(1);
    nftId = web3.utils.padLeft(web3.utils.toHex(newId), 64);
  }
  const workRank = (maxWorkRank ?? 0) + 1;
  const query = `INSERT INTO pending_burn
                 (contract_id, nft_id, artwork_id, artwork_rank)
                 VALUES (?, ${nftId}, ?, ?)`;
  const [res] = await sql.query(
    query,
    [contractId, workId, workRank],
  );
  sql.checkInsertNoDupResult(
    res,
    `create unrevealed burn ${contractId}/${nftId} work ${workId}`,
  );
  if (res.affectedRows === 1) {
    try {
      await imgSvc.buildImgForNewUnrevealedBurn(workId, workRank);
    } catch (err) {
      if (err instanceof imgSvc.NoImgForUnrevealedWorkError) {
        logger.error(err.message);
      } else {
        throw err;
      }
    }
  }
  return nftId;
}

class BadContractError extends Error {}
class BadWorkError extends Error {}
class BurnAlreadyRevealedError extends Error {}

async function revealBurn(contractId, nftId, editionId, rank) {
  const getPBProm = sql.query(
    `SELECT * FROM pending_burn
     WHERE contract_id=? AND nft_id=${nftId}`,
    [contractId],
  );
  const [bRows] = await sql.query(
    `SELECT artwork_id, edition_id, contract_id, nft_id
     FROM edition LEFT JOIN burn ON burn.edition_id=edition.id AND rank=?
     WHERE edition.id=?`,
    [rank, editionId],
  );
  const [pbRows] = await getPBProm;
  if (pbRows.length === 0) {
    throw new NotFoundError(`No burn to reveal for ${contractId}/${nftId}`);
  }
  if (bRows.length === 0) {
    throw new NotFoundError(`Edition to reveal (${editionId}) does not exist`);
  }
  if (bRows[0].edition_id === null) {
    throw new NotFoundError(
      `Burn to reveal (${editionId}/${rank}) does not exist`,
    );
  }
  if (bRows[0].artwork_id !== pbRows[0].artwork_id) {
    throw new BadWorkError(`Different works for burn to reveal (${bRows[0].artwork_id}) and pending (${pbRows[0].artwork_id})`);
  }
  if (bRows[0].contract_id !== null && bRows[0].contract_id !== contractId) {
    throw new BadContractError(`Different contract for burn to reveal (${bRows[0].contract_id}) and pending (${contractId})`);
  }
  if (
    bRows[0].nft_id !== null && `0x${bRows[0].nft_id.toString('hex')}` !== nftId
  ) {
    throw new BurnAlreadyRevealedError(`Different nftId for burn to reveal (${bRows[0].nft_id.toString('hex')}) and pending (${nftId})`);
  }
  const setBurnClause = ['contract_id=?', `nft_id=${nftId}`, 'show_owner=?'];
  const boundParams = [contractId, pbRows[0].show_owner];
  let res;
  if (pbRows[0].owner_id) {
    setBurnClause.push('owner_id=?');
    boundParams.push(pbRows[0].owner_id);
  } else if (pbRows[0].owner_eth_addr) {
    const addr = `0x${pbRows[0].owner_eth_addr.toString('hex')}`;
    logger.info(`Pending burn (${contractId}/${nftId} owned by non-collector`);
    const queryPO = `INSERT INTO pending_owner (edition_id, rank, eth_addr)
                     VALUES (?, ?, ${addr})
                     ON DUPLICATE KEY UPDATE eth_addr=${addr}`;
    [res] = await sql.query(queryPO, [editionId, rank]);
    sql.checkInsertDupResult(
      res,
      `insert pending owner ${addr} for ${editionId}/${rank}`,
    );
  }
  // TODO: await sql.query('START TRANSACTION');
  // This opens a pandora box on db.js and closing connections...
  [res] = await sql.query(
    `UPDATE burn SET ${setBurnClause.join(',')} WHERE edition_id=? AND rank=?`,
    [...boundParams, editionId, rank],
  );
  sql.checkUpdateResult(
    res,
    `Transfer pending burn ${contractId}/${nftId} to ${editionId}/${rank}`,
  );
  [res] = await sql.query(
    `DELETE FROM pending_burn WHERE contract_id=? AND nft_id=${nftId}`,
    [contractId],
  );
  sql.checkDelete(
    res,
    `Delete pending burn ${contractId}/${nftId} after transfer`,
  );
  // TODO: await sql.query('COMMIT');
}

/* Randomize array in-place using Durstenfeld shuffle algorithm */
function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
}

function revealShuffle(toReveal, revealPool, trueRandom) {
  if (trueRandom) {
    shuffle(revealPool);
  } else {
    revealPool.sort((a, b) => (a.burnCount - b.burnCount));
  }
  shuffle(toReveal);
  return toReveal.map((o, idx) => ({
    ...o,
    editionId: revealPool[idx].editionId,
    rank: revealPool[idx].rank,
  }));
}

async function revealArtwork(workId, trueRandom = true) {
  const promisePB = sql.query(
    `SELECT contract_id, nft_id
     FROM pending_burn
     WHERE owner_eth_addr IS NOT NULL
     AND artwork_id=?`,
    [workId],
  );
  const [rowsB] = await sql.query(
    `SELECT edition.id, rank,
            (SELECT COUNT(*) FROM burn b2 WHERE b2.edition_id=edition.id) bc
     FROM burn, edition
     WHERE burn.edition_id=edition.id
     AND edition.artwork_id=?`,
    [workId],
  );
  const [rowsPB] = await promisePB;
  const toReveal = rowsPB.map((r) => ({
    contractId: r.contract_id,
    nftId: `0x${r.nft_id.toString('hex')}`,
  }));
  const revealPool = rowsB.map((r) => ({
    editionId: r.id,
    rank: r.rank,
    burnCount: r.bc,
  }));
  const revealDecision = revealShuffle(toReveal, revealPool, trueRandom);
  await Promise.all(revealDecision.map(
    (d) => revealBurn(d.contractId, d.nftId, d.editionId, d.rank),
  ));
  const maxDel = revealPool.length - toReveal.length;
  const [res] = await sql.query(
    'DELETE FROM pending_burn WHERE artwork_id=?  LIMIT ?',
    [workId, maxDel],
  );
  if (res.affectedRows !== maxDel) {
    logger.warn(
      `Did not delete exactly ${maxDel} pending_burn: ${JSON.stringify(res)}`,
    );
  }
}

export default {
  BadContractError,
  BadWorkError,
  BurnAlreadyRevealedError,
  NotOnSaleError,
  NotOwnerError,
  NFTExistsError,
  RarenessChangeError,
  getBurnInfo,
  getBurnInfoByContractAndNFT,
  getERC721Meta,
  getMyBurns,
  setOwner,
  getOwnerByEditionAndRank,
  getOwnerByContractAndNFT,
  getContractAndNFT,
  createOrUpdateBurn,
  createBurnOnMint,
  createUnrevealedBurn,
  createBurn,
  revealArtwork,
  stopSale,
  onSale,
  setShowOwner,
  applyPendingOwnership,
  deleteBurn,
  testingExport: {
    revealShuffle,
    revealBurn,
  },
};
