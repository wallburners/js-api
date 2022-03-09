import sql from '../utils/db.js';
import logger from '../utils/logger.js';

import WhitelistEdition from '../models/WhitelistEdition.js';

import idSvc from './IDService.js';

function getWL(ethAddr) {
  return `SELECT whitelist_member.whitelist_id, edition_id, wei_price
          FROM whitelist, whitelist_edition, whitelist_member
          WHERE eth_addr = ${ethAddr}
          AND whitelist_member.whitelist_id=whitelist.id
          AND (ban_date IS NULL OR ban_date < NOW())
          AND NOW() BETWEEN start_date AND end_date
          AND whitelist_edition.whitelist_id=whitelist.id
          AND NOT EXISTS (SELECT nft_id FROM burn, edition, collector
                          WHERE burn.edition_id=edition.id
                          AND edition.artwork_id=whitelist.artwork_id
                          AND burn.owner_id=collector.id
                          AND collector.eth_addr=${ethAddr})`;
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
    `INSERT INTO whitelist (id, artwork_id, start_date, end_date)
        VALUES (?, ?, ?, ?)`,
    [newId, createParam.artworkId, createParam.startdate, createParam.enddate],
  );
  sql.checkInsertNoDupResult(
    res,
    `Whitelist ${newId} : ${JSON.stringify(createParam)}`,
  );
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
  return newId;
}

export default {
  getWhitelist,
  getWhitelistEdition,
  banMember,
  createWhitelist,
};
