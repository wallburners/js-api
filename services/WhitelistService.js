import sql from '../utils/db.js';
import logger from '../utils/logger.js';

import WhitelistEdition from '../models/WhitelistEdition.js';
import Burn from '../models/Burn.js';

import idSvc from './IDService.js';

function getWL(ethAddr) {
  return `SELECT whitelist_member.whitelist_id, edition_id, wei_price,
                 prereveal_wei_price
          FROM whitelist_member, whitelist
          LEFT JOIN whitelist_edition wle ON wle.whitelist_id=whitelist.id
          WHERE eth_addr = ${ethAddr}
          AND whitelist_member.whitelist_id=whitelist.id
          AND (ban_date IS NULL OR ban_date < NOW())
          AND NOW() BETWEEN start_date AND end_date`;
}

async function getWhitelist(artworkId, ethAddr) {
  if (ethAddr === undefined) {
    return [];
  }
  const query = `${getWL(ethAddr)} AND artwork_id = ?`;
  logger.debug(`Getting whitelist for ${ethAddr}/a=${artworkId} with ${query}`);
  const [rows] = await sql.query(query, [artworkId]);
  return rows.map((row) => new WhitelistEdition(row));
}

async function getWhitelistEdition(editionId, ethAddr) {
  if (ethAddr === undefined) {
    return [];
  }
  const query = `${getWL(ethAddr)} AND edition_id = ?`;
  logger.debug(`Getting whitelist for ${ethAddr}/e=${editionId} with ${query}`);
  const [rows] = await sql.query(query, [editionId]);
  return rows.map((row) => new WhitelistEdition(row));
}

async function banMember(whitelistId, ethAddr, banDate) {
  const [res] = await sql.query(
    `UPDATE whitelist_member SET ban_date=?
     WHERE whitelist_id=? AND eth_addr=${ethAddr}`,
    [banDate, whitelistId],
  );
  sql.checkUpdateResult(
    res,
    `Whitelist ${whitelistId} : banning ${ethAddr} till ${banDate}`,
  );
}

async function createWhitelist(createParam) {
  const newId = await idSvc.getId('whitelist');
  logger.debug(`Creating whitelist with id ${newId}`);
  let [res] = await sql.query(
    `INSERT INTO whitelist (id, artwork_id, start_date, end_date,
                            prereveal_wei_price)
        VALUES (?, ?, ?, ?, ?)`,
    [newId, createParam.artworkId, createParam.startdate, createParam.enddate,
      createParam.prerevealprice ?? null],
  );
  sql.checkInsertNoDupResult(
    res,
    `Whitelist ${newId} : ${JSON.stringify(createParam)}`,
  );
  // No editions for reveal whitelists
  if (createParam.editions) {
    for (let i = 0; i < createParam.editions.length; i++) {
      const { id, price } = createParam.editions[i];
      // eslint-disable-next-line no-await-in-loop
      [res] = await sql.query(
        `INSERT INTO whitelist_edition (whitelist_id, edition_id, wei_price)
         VALUES (?, ?, ?)`,
        [newId, id, price],
      );
      sql.checkInsertNoDupResult(
        res,
        `Whitelist_edition ${newId}/${id} : ${price}`,
      );
    }
  }
  return newId;
}

async function invalidateOnPurchase(burnId, buyerEth, price) {
  logger.debug(`Look for whitelist ${burnId}/${buyerEth}/${price}`);
  const { editionId } = Burn.fromBurnId(burnId);
  // Do not apply ban date
  const [rows] = await sql.query(
    `SELECT whitelist.id, wei_price, ban_date, prereveal_wei_price
     FROM whitelist_edition, whitelist_member, whitelist
     WHERE eth_addr = ${buyerEth}
     AND whitelist_member.whitelist_id=whitelist.id
     AND NOW() BETWEEN start_date AND end_date
     AND whitelist_edition.whitelist_id=whitelist.id
     AND whitelist_edition.edition_id=?`,
    [editionId],
  );
  if (rows.length === 0) {
    logger.debug(`No whitelist found for ${editionId}/${buyerEth}.`);
    return;
  }
  const wlPrice = rows[0].wei_price;
  if (wlPrice !== price) {
    logger.debug(`WL for ${editionId}/${buyerEth} but ${price}!=${wlPrice}`);
    return;
  }
  const wlId = rows[0].id;
  logger.debug(`Banning ${buyerEth} forever from ${wlId}/${editionId}.`);
  await banMember(wlId, buyerEth, '9999-12-31');
}

export default {
  getWhitelist,
  getWhitelistEdition,
  banMember,
  createWhitelist,
  invalidateOnPurchase,
};
