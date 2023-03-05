import assert from 'assert';
import crypto from 'crypto';

import sql from '../../utils/db.js';

import whitelistSvc from '../../services/WhitelistService.js';
import artworkSvc from '../../services/ArtworkService.js';
import editionSvc from '../../services/EditionService.js';

import data from '../helpers/data.js';
import ensureWalletCollector from '../helpers/setupAccount.js';
import createBurn from '../helpers/createBurn.js';

const artworkId = 3;
const editionId = '5';
const enddate = new Date('2222-02-22');

describe('getWLInfo', () => {
  it('gets info applicable whitelist', async () => {
    const wlInfo = await whitelistSvc.getWhitelist(artworkId, data.founderId);
    assert.strictEqual(wlInfo.length, 1);
    assert.strictEqual(wlInfo[0].whitelistid, 1);
    assert.strictEqual(wlInfo[0].editionid, '5');
    assert.strictEqual(wlInfo[0].price, '1500000000000');
    const wlEdInfo = await whitelistSvc.getWhitelistEdition(
      editionId,
      data.founderId,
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
    const wlInfo = await whitelistSvc.getWhitelist(artworkId, data.founderId);
    assert.strictEqual(wlInfo.length, 0);
    const wlEdInfo = await whitelistSvc.getWhitelistEdition(
      editionId,
      data.founderId,
    );
    assert.strictEqual(wlEdInfo.length, 0);
    const artworkArray = await artworkSvc.getArtworkShortByTag(
      'wl',
      'wallburners.art',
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
    let wlInfo = await whitelistSvc.getWhitelist(artworkId, data.founderId);
    assert.strictEqual(wlInfo.length, 0);
    wlInfo = await whitelistSvc.getWhitelistEdition(editionId, data.founderId);
    assert.strictEqual(wlInfo.length, 0);
    let artworkArray = await artworkSvc.getArtworkShortByTag(
      'wl',
      'wallburners.art',
      data.founderId,
    );
    assert.strictEqual(artworkArray[0].whitelisted, false);
    await sql.query(
      `UPDATE whitelist_member SET ban_date = NOW() - INTERVAL 10 SECOND
       WHERE eth_addr=${data.founderAccount}`,
    );
    wlInfo = await whitelistSvc.getWhitelist(artworkId, data.founderId);
    assert.strictEqual(wlInfo.length, 1);
    assert.strictEqual(wlInfo[0].whitelistid, 1);
    wlInfo = await whitelistSvc.getWhitelistEdition(editionId, data.founderId);
    assert.strictEqual(wlInfo.length, 1);
    assert.strictEqual(wlInfo[0].whitelistid, 1);
    artworkArray = await artworkSvc.getArtworkShortByTag(
      'wl',
      'wallburners.art',
      data.founderId,
    );
    assert.strictEqual(artworkArray[0].whitelisted, true);
    await sql.query(
      `UPDATE whitelist_member SET ban_date = NULL
       WHERE eth_addr=${data.founderAccount}`,
    );
  });

  it('If you bought a token, your WL is not valid anymore', async () => {
    const account = `0x${crypto.randomBytes(20).toString('hex')}`;
    const accountId = await ensureWalletCollector(account);
    await sql.query(
      `INSERT INTO whitelist_member (whitelist_id, eth_addr)
       VALUES (1, ${account})`,
    );
    let wlInfo = await whitelistSvc.getWhitelist(artworkId, accountId);
    assert.strictEqual(wlInfo.length, 1);
    wlInfo = await whitelistSvc.getWhitelistEdition(editionId, accountId);
    assert.strictEqual(wlInfo.length, 1);
    assert.strictEqual(wlInfo[0].whitelistid, 1);
    await sql.query(
      `UPDATE whitelist_member SET ban_date="9999-12-31"
       WHERE eth_addr=${account} AND whitelist_id=1`,
    );
    wlInfo = await whitelistSvc.getWhitelist(artworkId, accountId);
    assert.strictEqual(wlInfo.length, 0);
    wlInfo = await whitelistSvc.getWhitelistEdition(editionId, accountId);
    assert.strictEqual(wlInfo.length, 0);
    await sql.query(
      `DELETE FROM whitelist_member
       WHERE whitelist_id=1 AND eth_addr=${account}`,
    );
    await sql.query(
      'DELETE from burn WHERE edition_id=5 AND rank=2',
    );
  });

  after(async () => {
    await sql.query(
      'UPDATE whitelist_member SET ban_date=NULL WHERE whitelist_id=1',
    );
  });
});

describe('User in many WL not banned bug', () => {
  before(async () => {
    await sql.query(`INSERT INTO artwork (contract_id, id, name,
                                          description, birth)
                     VALUES (${data.wbCId}, 2222, 'wlw1',
                             '{"en":"d"}', '2000-01-01')`);
    await sql.query(`INSERT INTO artwork (contract_id, id, name,
                                          description, birth)
                     VALUES (${data.wbCId}, 2223, 'wlw1',
                             '{"en":"d"}', '2000-01-01')`);
    await sql.query(`INSERT INTO artwork_tag (artwork_id, tag)
                     VALUES (2222, 'wl222'), (2223, 'wl222')`);
    await sql.query(`INSERT INTO whitelist (id, artwork_id,
                                            start_date, end_date)
                     VALUES (2222, 2222, '2000-01-01', '2222-01-01')`);
    await sql.query(`INSERT INTO whitelist (id, artwork_id,
                                            start_date, end_date)
                     VALUES (2223, 2223, '2000-01-01', '2222-01-01')`);
    // User in 2 WL but banned from one.
    await sql.query(`INSERT INTO collector
                     (id, eth_addr, name, email, description, dns)
                     VALUES (2222, 0xdeadbeef, 'Dead beef',
                             'deadbeef@wallburners.art', '{"de":"ad"}',
                             'wallburners.art')`);
    await sql.query(`INSERT INTO whitelist_member
                     (whitelist_id, eth_addr, ban_date)
                     VALUES (2222, 0xdeadbeef, '9999-12-31')`);
    await sql.query(`INSERT INTO whitelist_member
                     (whitelist_id, eth_addr)
                     VALUES (2223, 0xdeadbeef)`);
  });

  it('User in 2 WL, banned from one. In WL on lists', async () => {
    const artworkArray = await artworkSvc.getArtworkShortByTag(
      'wl222',
      'wallburners.art',
      2222,
    );
    assert.strictEqual(artworkArray[0].id, 2222);
    assert.strictEqual(artworkArray[0].whitelisted, false);
    assert.strictEqual(artworkArray[1].id, 2223);
    assert.strictEqual(artworkArray[1].whitelisted, true);
  });

  after(async () => {
    await sql.query('DELETE FROM collector WHERE id=2222');
    await sql.query(
      'DELETE FROM whitelist_member WHERE whitelist_id IN (2222, 2223)',
    );
    await sql.query('DELETE FROM artwork_tag WHERE tag="wl222"');
    await sql.query('DELETE FROM whitelist WHERE id IN (2222, 2223)');
    await sql.query('DELETE FROM artwork WHERE id IN (2222, 2223)');
  });
});

describe('Existence of WL info for public', () => {
  let edId;
  let workId;
  let wlId;

  before(async () => {
    ({ workId, editionId: edId } = await createBurn(1, {
      timestamp: new Date('2021-01-01').getTime() / 1000,
      droptimestamp: new Date('2222-02-22').getTime() / 1000,
    }));
    wlId = await whitelistSvc.createWhitelist({
      artworkId: workId,
      editions: [{ id: edId, price: '1000000000000' }],
      startdate: '2021-01-01',
      enddate: '2222-02-22',
    });
    const query = `INSERT INTO whitelist_member (whitelist_id, email)
                   VALUES (?, 'anyemail@anydomain.com')`;
    await sql.query(query, [wlId]);
  });

  it('WL for edition', async () => {
    let work = await editionSvc.getEditionInfo(edId);
    assert.strictEqual(work.editions[0].haswhitelist, true);
    work = await artworkSvc.getArtworkById(workId);
    assert.strictEqual(work.editions[0].haswhitelist, true);
  });

  it('WL validity dates', async () => {
    await sql.query(
      'UPDATE whitelist SET start_date=\'2222-01-01\' WHERE id=?',
      [wlId],
    );
    const work = await editionSvc.getEditionInfo(edId, null);
    assert.strictEqual(work.editions[0].haswhitelist, false);
    await sql.query(
      'UPDATE whitelist SET start_date=\'2021-01-01\' WHERE id=?',
      [wlId],
    );
  });

  it('WL only if at least one burn not owned', async () => {
    await sql.query(
      'UPDATE burn SET owner_id=1 WHERE edition_id=? AND rank=1',
      [edId],
    );
    const work = await editionSvc.getEditionInfo(edId, null);
    assert.strictEqual(work.editions[0].haswhitelist, false);
    await sql.query(
      'UPDATE burn SET owner_id=NULL WHERE edition_id=? AND rank=1',
      [edId],
    );
  });

  it('WL only if at least one member', async () => {
    await sql.query(
      'DELETE FROM whitelist_member WHERE whitelist_id=?',
      [wlId],
    );
    const work = await editionSvc.getEditionInfo(edId, null);
    assert.strictEqual(work.editions[0].haswhitelist, false);
    const query = `INSERT INTO whitelist_member (whitelist_id, email)
                   VALUES (?, 'anyemail@anydomain.com')`;
    await sql.query(query, [wlId]);
  });
});
