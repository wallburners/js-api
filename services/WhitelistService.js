import sql from '../utils/db.js';
import logger from '../utils/logger.js';

import WhitelistEdition from '../models/WhitelistEdition.js';

import idSvc from './IDService.js';
import fiatPriceSvc from './FiatPriceService.js';

const GET_WL = `SELECT whitelist_member.whitelist_id, edition_id, wei_price,
                       whitelist.prereveal_wei_price, eur_cent_price,
                       whitelist.prereveal_eur_cent_price, symbol
                FROM whitelist_member, collector, whitelist
                JOIN artwork ON artwork.id=artwork_id
                JOIN contract ON contract.id=artwork.contract_id
                LEFT JOIN whitelist_edition wle ON wle.whitelist_id=whitelist.id
                WHERE collector.id=?
                AND (
                  whitelist_member.eth_addr=collector.eth_addr
                  OR ( whitelist_member.email=collector.email
                       AND collector.email_valid=1 )
                ) AND whitelist_member.whitelist_id=whitelist.id
                AND (ban_date IS NULL OR ban_date < NOW())
                AND NOW() BETWEEN start_date AND end_date`;

async function getWhitelist(artworkId, buyerId) {
  if (buyerId === undefined) {
    return [];
  }
  const query = `${GET_WL} AND artwork_id = ?`;
  logger.debug(`Getting whitelist for ${buyerId}/a=${artworkId} with ${query}`);
  const [rows] = await sql.query(query, [buyerId, artworkId]);
  const rate = rows.length === 0 ? undefined
    : await fiatPriceSvc.getRate(rows[0].symbol);
  return rows.map((row) => new WhitelistEdition(row, rate));
}

async function getWhitelistEdition(editionId, buyerId) {
  if (buyerId === undefined) {
    return [];
  }
  const query = `${GET_WL} AND edition_id = ?`;
  logger.debug(`Getting whitelist for ${buyerId}/e=${editionId} with ${query}`);
  const [rows] = await sql.query(query, [buyerId, editionId]);
  const rate = rows.length === 0 ? undefined
    : await fiatPriceSvc.getRate(rows[0].symbol);
  return rows.map((row) => new WhitelistEdition(row, rate));
}

async function banMember(whitelistId, buyerId, banDate) {
  logger.debug(`Whitelist ${whitelistId}: banning ${buyerId} till ${banDate}`);
  const [res] = await sql.query(
    `UPDATE whitelist_member SET ban_date=?
     WHERE whitelist_id=?
     AND (
       eth_addr=(SELECT eth_addr FROM collector WHERE id = ?)
       OR email=(SELECT email FROM collector WHERE id = ?)
     )`,
    [banDate, whitelistId, buyerId, buyerId],
  );
  // Up to 2 updates (email and wallet)
  if (res.affectedRows === 0 || res.affectedRows > 2) {
    logger.error(
      `Whitelist ${whitelistId} : banning ${buyerId} till ${banDate} - BAD update result : ${JSON.stringify(res)}`,
    );
  } else if (res.changedRows === 0 || res.changedRows > 2) {
    logger.warn(
      `Whitelist ${whitelistId} : banning ${buyerId} till ${banDate} - unexpected update result : ${JSON.stringify(res)}`,
    );
  }
}

async function createWhitelist(createParam) {
  const newId = await idSvc.getId('whitelist');
  logger.debug(`Creating whitelist with id ${newId}`);
  let [res] = await sql.query(
    `INSERT INTO whitelist (id, artwork_id, start_date, end_date,
                            prereveal_wei_price, prereveal_eur_cent_price)
        VALUES (?, ?, ?, ?, ?, ?)`,
    [newId, createParam.artworkId, createParam.startdate, createParam.enddate,
      createParam.prerevealprice ?? null,
      createParam.prerevealeurcentprice ?? null],
  );
  sql.checkInsertNoDupResult(
    res,
    `Whitelist ${newId} : ${JSON.stringify(createParam)}`,
  );
  // No editions for reveal whitelists
  if (createParam.editions) {
    for (let i = 0; i < createParam.editions.length; i++) {
      const { id, price, eurcentprice } = createParam.editions[i];
      // eslint-disable-next-line no-await-in-loop
      [res] = await sql.query(
        `INSERT INTO whitelist_edition (whitelist_id, edition_id, wei_price,
                                        eur_cent_price)
         VALUES (?, ?, ?, ?)`,
        [newId, id, price, eurcentprice],
      );
      sql.checkInsertNoDupResult(
        res,
        `Whitelist_edition ${newId}/${id} : ${price}`,
      );
    }
  }
  return newId;
}

async function invalidateOnPurchase(editionId, buyerId, price) {
  logger.debug(
    `Look for whitelist ${editionId}/${buyerId}/${price}`,
  );
  //  Do not apply ban date because members get locked out temporarily during
  // purchase to avoid double uses of WL.
  const query = `SELECT whitelist.id, wei_price wlPrice, ban_date
                 FROM whitelist_edition, whitelist_member, whitelist, collector
                 WHERE (
                   whitelist_member.eth_addr=collector.eth_addr
                   OR whitelist_member.email=collector.email
                 ) AND whitelist_member.whitelist_id=whitelist.id
                 AND collector.id=?
                 AND NOW() BETWEEN start_date AND end_date
                 AND whitelist_edition.whitelist_id=whitelist.id
                 AND whitelist_edition.edition_id=?`;
  const params = [buyerId, editionId];
  const [rows] = await sql.query(query, params);
  if (rows.length === 0) {
    logger.debug(
      `No WL found for burn ${editionId}/${buyerId}`,
    );
    return;
  }
  //  We get string from DB and BigInt from blockchain
  // eslint-disable-next-line eqeqeq
  const wlAtPrice = rows.filter((r) => r.wlPrice == price);
  if (wlAtPrice.length === 0) {
    logger.debug(
      `WL found for burn ${editionId}/${buyerId} but not for price ${price}`,
    );
    return;
  }
  if (wlAtPrice.length > 1) {
    logger.info(
      `Too many WL at price ${price} : ${JSON.stringify(wlAtPrice)}`,
    );
  }
  const [{ id: wlId }] = wlAtPrice;
  logger.debug(`Banning ${buyerId} forever from ${wlId} after buy.`);
  await banMember(wlId, buyerId, '9999-12-31');
}

async function invalidateOnUnrevealedPurchase(workId, buyerId, price) {
  logger.debug(
    `Look for unrevealed whitelist ${workId}/${buyerId}/${price}`,
  );
  //  Do not apply ban date because members get locked out temporarily during
  // purchase to avoid double uses of WL.
  const query = `SELECT whitelist.id, prereveal_wei_price wlPrice, ban_date
                 FROM whitelist_member, whitelist, collector
                 WHERE (
                   whitelist_member.eth_addr=collector.eth_addr
                   OR whitelist_member.email=collector.email
                 ) AND whitelist_member.whitelist_id=whitelist.id
                 AND collector.id=?
                 AND NOW() BETWEEN start_date AND end_date
                 AND whitelist.artwork_id=?`;
  const params = [buyerId, workId];
  const [rows] = await sql.query(query, params);
  if (rows.length === 0) {
    logger.debug(`No unreveald WL found for ${workId}/${buyerId}`);
    return;
  }
  //  We get string from DB and BigInt from blockchain
  // eslint-disable-next-line eqeqeq
  const wlAtPrice = rows.filter((r) => r.wlPrice == price);
  if (wlAtPrice.length === 0) {
    logger.debug(
      `WL found for unrevealed ${workId}/${buyerId} but not for price ${price}`,
    );
    return;
  }
  if (wlAtPrice.length > 1) {
    logger.info(
      `Too many unrevealed WL at price ${price} : ${JSON.stringify(wlAtPrice)}`,
    );
  }
  const [{ id: wlId }] = wlAtPrice;
  logger.debug(`Banning ${buyerId} forever from ${wlId} after unrevealed buy.`);
  await banMember(wlId, buyerId, '9999-12-31');
}

export default {
  getWhitelist,
  getWhitelistEdition,
  banMember,
  createWhitelist,
  invalidateOnPurchase,
  invalidateOnUnrevealedPurchase,
};
