import assert from 'assert';

import sql from '../../utils/db.js';
import web3 from '../../utils/web3.js';

import whitelistSvc from '../../services/WhitelistService.js';
import artworkSvc from '../../services/ArtworkService.js';

import data from '../helpers/data.js';
import ensureWalletCollector from '../helpers/setupAccount.js';

const artworkId = 3;
const editionId = '5';
let enddate;

describe('getWLInfo', () => {
  before(async () => {
    const [rows] = await sql.query(
      'SELECT end_date FROM whitelist WHERE artwork_id=?',
      [artworkId],
    );
    enddate = rows[0].end_date;
  });

  it('gets info applicable whitelist', async () => {
    const wlInfo = await whitelistSvc.getWhitelist(
      artworkId,
      data.founderAccount,
    );
    assert.strictEqual(wlInfo.length, 1);
    assert.strictEqual(wlInfo[0].whitelistid, 1);
    assert.strictEqual(wlInfo[0].editionid, '5');
    assert.strictEqual(wlInfo[0].price, '1500000000000');
    const wlEdInfo = await whitelistSvc.getWhitelistEdition(
      editionId,
      data.founderAccount,
    );
    assert.strictEqual(wlEdInfo.length, 1);
    assert.strictEqual(wlEdInfo[0].whitelistid, 1);
    assert.strictEqual(wlEdInfo[0].editionid, '5');
    assert.strictEqual(wlEdInfo[0].price, '1500000000000');
  });

  it('Closed WL do not apply', async () => {
    await sql.query(
      `UPDATE whitelist SET end_date = NOW() - INTERVAL 10 SECOND
       WHERE artwork_id=?`,
      [artworkId],
    );
    const wlInfo = await whitelistSvc.getWhitelist(
      artworkId,
      data.founderAccount,
    );
    assert.strictEqual(wlInfo.length, 0);
    const wlEdInfo = await whitelistSvc.getWhitelistEdition(
      editionId,
      data.founderAccount,
    );
    assert.strictEqual(wlEdInfo.length, 0);
    const artworkArray = await artworkSvc.getArtworkShortByTag(
      'wl',
      data.founderId,
    );
    assert.strictEqual(artworkArray[0].whitelisted, false);
    await sql.query(
      'UPDATE whitelist SET end_date = ? WHERE artwork_id=?',
      [enddate, artworkId],
    );
  });

  it('WL do not apply to banned users', async () => {
    await sql.query(`UPDATE whitelist_member
                     SET ban_date = NOW() + INTERVAL 10 SECOND
                     WHERE eth_addr=${data.founderAccount}`);
    let wlInfo = await whitelistSvc.getWhitelist(
      artworkId,
      data.founderAccount,
    );
    assert.strictEqual(wlInfo.length, 0);
    wlInfo = await whitelistSvc.getWhitelistEdition(
      editionId,
      data.founderAccount,
    );
    assert.strictEqual(wlInfo.length, 0);
    let artworkArray = await artworkSvc.getArtworkShortByTag(
      'wl',
      data.founderId,
    );
    assert.strictEqual(artworkArray[0].whitelisted, false);
    await sql.query(
      `UPDATE whitelist_member SET ban_date = NOW() - INTERVAL 10 SECOND
       WHERE eth_addr=${data.founderAccount}`,
    );
    wlInfo = await whitelistSvc.getWhitelist(artworkId, data.founderAccount);
    assert.strictEqual(wlInfo.length, 1);
    assert.strictEqual(wlInfo[0].whitelistid, 1);
    wlInfo = await whitelistSvc.getWhitelistEdition(
      editionId,
      data.founderAccount,
    );
    assert.strictEqual(wlInfo.length, 1);
    assert.strictEqual(wlInfo[0].whitelistid, 1);
    artworkArray = await artworkSvc.getArtworkShortByTag(
      'wl',
      data.founderId,
    );
    assert.strictEqual(artworkArray[0].whitelisted, true);
    await sql.query(
      `UPDATE whitelist_member SET ban_date = NULL
       WHERE eth_addr=${data.founderAccount}`,
    );
  });

  it('If you bought a token, your WL is not valid anymore', async () => {
    const { address: account } = await web3.eth.accounts.create();
    await ensureWalletCollector(account);
    await sql.query(
      `INSERT INTO whitelist_member (whitelist_id, eth_addr)
       VALUES (1, ${account})`,
    );
    let wlInfo = await whitelistSvc.getWhitelist(artworkId, account);
    assert.strictEqual(wlInfo.length, 1);
    wlInfo = await whitelistSvc.getWhitelistEdition(editionId, account);
    assert.strictEqual(wlInfo.length, 1);
    assert.strictEqual(wlInfo[0].whitelistid, 1);
    await sql.query(
      `UPDATE whitelist_member SET ban_date="9999-12-31"
       WHERE eth_addr=${account} AND whitelist_id=1`,
    );
    wlInfo = await whitelistSvc.getWhitelist(artworkId, account);
    assert.strictEqual(wlInfo.length, 0);
    wlInfo = await whitelistSvc.getWhitelistEdition(editionId, account);
    assert.strictEqual(wlInfo.length, 0);
    await sql.query(
      `DELETE FROM whitelist_member
       WHERE whitelist_id=1 AND eth_addr=${account}`,
    );
    await sql.query(
      'DELETE from burn WHERE edition_id=5 AND rank=2',
    );
  });
});
