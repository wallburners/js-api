import assert from 'assert';
import fetch from 'node-fetch';

import sql from '../../utils/db.js';
import web3 from '../../utils/web3.js';

import Burn from '../../models/Burn.js';

import artworkSvc from '../../services/ArtworkService.js';
import editionSvc from '../../services/EditionService.js';
import burnSvc from '../../services/BurnService.js';
import whitelistSvc from '../../services/WhitelistService.js';
import tagSvc from '../../services/TagService.js';

import { login } from '../helpers/login.js';

import testConfig from '../config.js';

let artworkId;
let editionId;
let wlId;
let rank;
let wlAccount;
let authHeaderWL;
let authHeaderNotWL;
const tag = `wl${Date.now()}`;

describe('Purchase a burn', () => {
  before(async () => {
    artworkId = await artworkSvc.createArtwork({
      name: 'Test integration WWL',
      rawdescription: {},
      lat: 49.5086000,
      long: 0.1169000,
      timestamp: new Date('2021-01-01').getTime() / 1000,
      droptimestamp: new Date('2222-02-22').getTime() / 1000,
      tags: { tag },
    });
    await tagSvc.addArtworkTag(artworkId, tag);
    editionId = await editionSvc.createEdition({ artworkId, description: {} });
    rank = await burnSvc.createBurn(editionId);
    await burnSvc.onSale(editionId, rank, '2000000000000', null);
    wlId = await whitelistSvc.createWhitelist({
      artworkId,
      editions: [{ id: editionId, price: '1000000000000' }],
      startdate: '2021-01-01',
      enddate: '2222-02-22',
    });
    let notWLAccount;
    [, , , , , wlAccount, notWLAccount] = await web3.eth.getAccounts();
    const query = `INSERT INTO whitelist_member (whitelist_id, eth_addr)
                   VALUES (?, ${wlAccount})`;
    await sql.query(query, [wlId]);
    ({ authHeader: authHeaderWL } = await login(wlAccount));
    ({ authHeader: authHeaderNotWL } = await login(notWLAccount));
  });

  it('Try to buy from account not in WL', async () => {
    const res = await fetch(
      `${testConfig.server}/burn/${editionId}/${rank}/purchasetoken`,
      { headers: { Authorization: authHeaderNotWL } },
    );
    assert.strictEqual(res.status, 409);
  });

  it('Account not in WL => drop dates everywhere', async () => {
    let res = await fetch(
      `${testConfig.server}/tags/${tag}/works`,
      { headers: { Authorization: authHeaderNotWL } },
    );
    assert.strictEqual(res.status, 200);
    const artworkRes = await res.json();
    assert.strictEqual(artworkRes.works.length, 1);
    assert.strictEqual(artworkRes.works[0].id, artworkId);
    assert.strictEqual(artworkRes.works[0].droptimestamp, 7956835200);
    assert.strictEqual(artworkRes.works[0].whitelisted, false);
    res = await fetch(
      `${testConfig.server}/work/${artworkId}`,
      { headers: { Authorization: authHeaderNotWL } },
    );
    assert.strictEqual(res.status, 200);
    let artwork = await res.json();
    assert.strictEqual(artwork.id, artworkId);
    assert.strictEqual(artwork.droptimestamp, 7956835200);
    res = await fetch(
      `${testConfig.server}/edition/${editionId}`,
      { headers: { Authorization: authHeaderNotWL } },
    );
    assert.strictEqual(res.status, 200);
    artwork = await res.json();
    assert.strictEqual(artwork.id, artworkId);
    assert.strictEqual(artwork.droptimestamp, 7956835200);
  });

  it('Account in WL => drop dates on lists but whitelisted', async () => {
    let res = await fetch(
      `${testConfig.server}/tags/${tag}/works`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    const artworkRes = await res.json();
    assert.strictEqual(artworkRes.works.length, 1);
    assert.strictEqual(artworkRes.works[0].id, artworkId);
    assert.strictEqual(artworkRes.works[0].droptimestamp, 7956835200);
    assert.strictEqual(artworkRes.works[0].whitelisted, true);
    res = await fetch(
      `${testConfig.server}/work/${artworkId}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    let artwork = await res.json();
    assert.strictEqual(artwork.id, artworkId);
    assert.strictEqual(artwork.droptimestamp, undefined);
    assert.strictEqual(artwork.editions[0].total, 1);
    assert.strictEqual(artwork.editions[0].left, 1);
    assert.strictEqual(artwork.whitelisted, true);
    res = await fetch(
      `${testConfig.server}/edition/${editionId}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    artwork = await res.json();
    assert.strictEqual(artwork.id, artworkId);
    assert.strictEqual(artwork.droptimestamp, undefined);
    assert.strictEqual(artwork.whitelisted, true);
  });

  it('Account in WL for burn not on sale => available for sale', async () => {
    await burnSvc.stopSale(editionId, rank, null);
    let res = await fetch(
      `${testConfig.server}/tags/${tag}/works`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    const artworkRes = await res.json();
    assert.strictEqual(artworkRes.works.length, 1);
    assert.strictEqual(artworkRes.works[0].id, artworkId);
    assert.strictEqual(artworkRes.works[0].droptimestamp, 7956835200);
    assert.strictEqual(artworkRes.works[0].whitelisted, true);
    res = await fetch(
      `${testConfig.server}/work/${artworkId}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    let artwork = await res.json();
    assert.strictEqual(artwork.id, artworkId);
    assert.strictEqual(artwork.droptimestamp, undefined);
    assert.strictEqual(artwork.editions[0].total, 1);
    assert.strictEqual(artwork.editions[0].left, 1);
    assert.strictEqual(artwork.whitelisted, true);
    res = await fetch(
      `${testConfig.server}/edition/${editionId}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    artwork = await res.json();
    assert.strictEqual(artwork.id, artworkId);
    assert.strictEqual(artwork.droptimestamp, undefined);
    assert.strictEqual(artwork.editions[0].total, 1);
    assert.strictEqual(artwork.editions[0].left, 1);
    assert.strictEqual(artwork.whitelisted, true);
    await burnSvc.onSale(editionId, rank, '2000000000000', null);
  });

  it('Try to buy from account in WL twice', async () => {
    let res = await fetch(
      `${testConfig.server}/burn/${editionId}/${rank}/purchasetoken`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    res = await fetch(
      `${testConfig.server}/burn/${editionId}/${rank}/purchasetoken`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 409);
    res = await fetch(
      `${testConfig.server}/tags/${tag}/works`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    const artworkRes = await res.json();
    assert.strictEqual(artworkRes.works.length, 1);
    assert.strictEqual(artworkRes.works[0].id, artworkId);
    assert.strictEqual(artworkRes.works[0].droptimestamp, 7956835200);
    assert.strictEqual(artworkRes.works[0].whitelisted, false);
    await whitelistSvc.banMember(wlId, wlAccount, new Date(Date.now() - 1000));
    res = await fetch(
      `${testConfig.server}/burn/${editionId}/${rank}/purchasetoken`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    const { tokenId, price, params } = await res.json();
    assert.strictEqual(params[0], tokenId);
    assert.strictEqual(params[1], '1000000000000');
    assert.strictEqual(params[1], price);
    assert.strictEqual(params[4], '0');
    const buyCall = web3.PNFT[1].methods.buyAtPrice(...params);
    const gasEstimate = await buyCall.estimateGas({
      from: wlAccount,
      value: 1000000000000,
    });
    await buyCall.send({
      from: wlAccount,
      value: 1000000000000,
      gas: gasEstimate,
    });
    const newOwner = await web3.PNFT[1].methods.ownerOf(tokenId).call();
    assert.strictEqual(newOwner, wlAccount);
    let rows = { length: 0 };
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT collector.eth_addr dbOwner, wei_price FROM burn, collector
         WHERE burn.owner_id=collector.id AND nft_id=${tokenId}
         AND wei_price IS NULL`,
      );
    }
    const dbOwner = `0x${rows[0].dbOwner.toString('hex')}`;
    assert.strictEqual(dbOwner, wlAccount.toLowerCase());
    assert.strictEqual(rows[0].wei_price, null);
    // Cannot buy again before it opens to public
    res = await fetch(
      `${testConfig.server}/burn/${editionId}/${rank}/purchasetoken`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 409);
  });

  it('After buying, transfer and try to buy again', async () => {
    const { address: receiver } = await web3.eth.accounts.create();
    const tokenId = Burn.toBurnId(editionId, rank);
    const xferCall = web3.PNFT[1].methods.transferFrom(
      wlAccount,
      receiver,
      tokenId,
    );
    const gasEstimate = await xferCall.estimateGas({ from: wlAccount });
    await xferCall.send({ from: wlAccount, gas: gasEstimate });
    const newOwner = await web3.PNFT[1].methods.ownerOf(tokenId).call();
    assert.strictEqual(newOwner, receiver);
    let rows = { length: 0 };
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT eth_addr dbOwner FROM pending_owner
         WHERE edition_id=? AND rank=?`,
        [editionId, rank],
      );
    }
    const dbOwner = `0x${rows[0].dbOwner.toString('hex')}`;
    assert.strictEqual(dbOwner, receiver.toLowerCase());
    //  Shift back ban date by 10 minutes (just to avoid being blocked
    // by preivous purchase ban date).
    let [res] = await sql.query(
      `UPDATE whitelist_member
       SET ban_date = ban_date - INTERVAL 10 MINUTE
       WHERE whitelist_id=? AND eth_addr=${wlAccount}`,
      [wlId],
    );
    assert.strictEqual(res.affectedRows, 1);
    res = await fetch(
      `${testConfig.server}/burn/${editionId}/${rank}/purchasetoken`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 409);
  });
});
