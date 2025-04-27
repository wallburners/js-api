import assert from 'assert';
import fetch from 'node-fetch';

import sql from '../../utils/db.js';

import Burn from '../../models/Burn.js';

import artworkSvc from '../../services/ArtworkService.js';
import editionSvc from '../../services/EditionService.js';
import burnSvc from '../../services/BurnService.js';
import whitelistSvc from '../../services/WhitelistService.js';
import tagSvc from '../../services/TagService.js';
import contractSvc from '../../services/ContractService.js';

import { login } from '../helpers/login.js';
import createBurnToReveal from '../helpers/createBurnToReveal.js';
import createBurn from '../helpers/createBurn.js';
import data from '../helpers/data.js';

import testConfig from '../config.js';

const contractInfo = await contractSvc.getContractByDns('wallburners.art');
const contract = await contractInfo.smartContract();
const [, , , , , wlAccount, notWLAccount] = await contract.getAccounts();
const { authHeader: authHeaderWL, id: wlAccountId } = await login(wlAccount);
const { authHeader: authHeaderNotWL } = await login(notWLAccount);

describe('Purchase a burn', () => {
  let artworkId;
  let editionId;
  let wlId;
  let rank;
  const tag = `wl${Date.now()}`;

  before(async () => {
    artworkId = await artworkSvc.createArtwork({
      name: 'Test integration WWL',
      rawdescription: {},
      lat: 49.5086000,
      long: 0.1169000,
      timestamp: new Date('2021-01-01').getTime() / 1000,
      droptimestamp: new Date('2222-02-22').getTime() / 1000,
      tags: { tag },
      contractid: data.wbCId,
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
    const query = `INSERT INTO whitelist_member (whitelist_id, eth_addr)
                   VALUES (?, ${wlAccount})`;
    await sql.query(query, [wlId]);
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
    const { whitelisted } = await res.json();
    assert.strictEqual(whitelisted, true);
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
    await whitelistSvc.banMember(
      wlId,
      wlAccountId,
      new Date(Date.now() - 1000),
    );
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
    const buyCall = contract.methods.buyAtPrice(...params);
    const gasEstimate = await buyCall.estimateGas({
      from: wlAccount,
      value: 1000000000000,
    });
    await buyCall.send({
      from: wlAccount,
      value: 1000000000000,
      gas: gasEstimate,
    });
    const newOwner = await contract.methods.ownerOf(tokenId).call();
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
    const [[{ ban_date: banDate }]] = await sql.query(
      `SELECT ban_date FROM whitelist_member WHERE whitelist_id=?
       AND eth_addr=${wlAccount}`,
      [wlId],
    );
    assert.ok(
      banDate.getTime() > (new Date('3000-01-01')).getTime(),
      `Ban date (${banDate}) too early wl=${wlId}`,
    );
  }).timeout(6000);

  it('After buying, transfer and try to buy again', async () => {
    const { address: receiver } = await contract.createAccount();
    const tokenId = Burn.toBurnId(editionId, rank);
    const xferCall = contract.methods.transferFrom(
      wlAccount,
      receiver,
      tokenId,
    );
    const gasEstimate = await xferCall.estimateGas({ from: wlAccount });
    await xferCall.send({ from: wlAccount, gas: gasEstimate });
    const newOwner = await contract.methods.ownerOf(tokenId).call();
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
  }).timeout(4000);
});

describe('Unrevealed burns', () => {
  let workId;
  let editionId;
  let nftIds;
  let wlId;
  const tag = `uwl${Date.now()}`;

  before(async () => {
    ({
      workId,
      editionId,
      nftIds,
    } = await createBurnToReveal(2));
    // Need two so that WL blocks, not availability
    await tagSvc.addArtworkTag(workId, tag);
    await sql.query(
      `UPDATE artwork
       SET reveal_date="2122-10-01", drop_date="2062-01-01"
       WHERE id=?`,
      [workId],
    );
    wlId = await whitelistSvc.createWhitelist({
      artworkId: workId,
      prerevealprice: '1000000000000',
      startdate: '2021-01-01',
      enddate: '2222-02-22',
    });
    const query = `INSERT INTO whitelist_member (whitelist_id, eth_addr)
                   VALUES (?, ${wlAccount})`;
    await sql.query(query, [wlId]);
  });

  it('Try to buy from account not in WL', async () => {
    const res = await fetch(
      `${testConfig.server}/burnpurchasetoken/${workId}`,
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
    const workRes = await res.json();
    assert.strictEqual(workRes.works.length, 1);
    assert.strictEqual(workRes.works[0].id, workId);
    assert.strictEqual(workRes.works[0].droptimestamp, 2903299200);
    assert.strictEqual(workRes.works[0].whitelisted, false);
    res = await fetch(
      `${testConfig.server}/work/${workId}`,
      { headers: { Authorization: authHeaderNotWL } },
    );
    assert.strictEqual(res.status, 200);
    let work = await res.json();
    assert.strictEqual(work.id, workId);
    assert.strictEqual(work.droptimestamp, 2903299200);
    res = await fetch(
      `${testConfig.server}/edition/${editionId}`,
      { headers: { Authorization: authHeaderNotWL } },
    );
    assert.strictEqual(res.status, 200);
    work = await res.json();
    assert.strictEqual(work.id, workId);
    assert.strictEqual(work.droptimestamp, 2903299200);
  });

  it('Account in WL => drop dates on lists but whitelisted', async () => {
    let res = await fetch(
      `${testConfig.server}/tags/${tag}/works`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    const { works } = await res.json();
    assert.strictEqual(works.length, 1);
    assert.strictEqual(works[0].id, workId);
    assert.strictEqual(works[0].droptimestamp, 2903299200);
    assert.strictEqual(works[0].whitelisted, true);
    res = await fetch(
      `${testConfig.server}/work/${workId}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    let work = await res.json();
    assert.strictEqual(work.id, workId);
    assert.strictEqual(work.droptimestamp, undefined);
    assert.strictEqual(work.editions[0].total, 2);
    assert.strictEqual(work.whitelisted, true);
    assert.strictEqual(work.prerevealprice, '1000000000000');
    assert.strictEqual(work.pricetag, '0.000001 ETH');
    res = await fetch(
      `${testConfig.server}/edition/${editionId}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    work = await res.json();
    assert.strictEqual(work.id, workId);
    assert.strictEqual(work.droptimestamp, undefined);
    assert.strictEqual(work.whitelisted, true);
    assert.strictEqual(work.prerevealprice, '1000000000000');
    assert.strictEqual(work.pricetag, '0.000001 ETH');
  });

  it('Try to buy from account in WL twice', async () => {
    let res = await fetch(
      `${testConfig.server}/burnpurchasetoken/${workId}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    res = await fetch(
      `${testConfig.server}/burnpurchasetoken/${workId}`,
      { headers: { Authorization: authHeaderWL } },
    );
    //  WL is blocked by previous attempt, one is available but drop date
    // in the future
    assert.strictEqual(res.status, 409);
    assert.match(await res.text(), /Unrevealed burn .* is not for sale/);
    res = await fetch(
      `${testConfig.server}/tags/${tag}/works`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    const workRes = await res.json();
    assert.strictEqual(workRes.works.length, 1);
    assert.strictEqual(workRes.works[0].id, workId);
    assert.strictEqual(workRes.works[0].droptimestamp, 2903299200);
    assert.strictEqual(workRes.works[0].whitelisted, false);
    await whitelistSvc.banMember(
      wlId,
      wlAccountId,
      new Date(Date.now() - 1000),
    );
    res = await fetch(
      `${testConfig.server}/burnpurchasetoken/${workId}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    const { price, whitelisted, params } = await res.json();
    assert.strictEqual(params[0], nftIds[1]);
    assert.strictEqual(params[1], '1000000000000');
    assert.strictEqual(params[1], price);
    assert.strictEqual(params[4], '0');
    assert.strictEqual(whitelisted, true);
    const buyCall = contract.methods.buyAtPrice(...params);
    const gasEstimate = await buyCall.estimateGas({
      from: wlAccount,
      value: 1000000000000,
    });
    await buyCall.send({
      from: wlAccount,
      value: 1000000000000,
      gas: gasEstimate,
    });
    const { methods } = contract;
    const newOwner = await methods.ownerOf(nftIds[1]).call();
    assert.strictEqual(newOwner, wlAccount);
    let rows = { length: 0 };
    while (rows.length === 0 || rows[0].dbOwner === null) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT owner_eth_addr dbOwner, artwork_rank FROM pending_burn
         WHERE nft_id=${params[0]}
         AND contract_id=?`,
        [data.wbCId],
      );
    }
    const dbOwner = `0x${rows[0].dbOwner.toString('hex')}`;
    assert.strictEqual(dbOwner, wlAccount.toLowerCase());
    // Because sale_in_progress blocked the firt one.
    assert.strictEqual(rows[0].artwork_rank, 2);
    await sql.query(
      `UPDATE pending_burn
       SET sale_in_progress_since="2020-02-02"
       WHERE artwork_id=?`,
      [workId],
    );
    // Cannot buy again before it opens to public
    res = await fetch(
      `${testConfig.server}/burnpurchasetoken/${workId}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 409);
    const [[{ ban_date: banDate }]] = await sql.query(
      `SELECT ban_date FROM whitelist_member WHERE whitelist_id=?
       AND eth_addr=${wlAccount}`,
      [wlId],
    );
    assert.ok(
      banDate.getTime() > (new Date('3000-01-01')).getTime(),
      `Ban date (${banDate}) too early`,
    );
  }).timeout(4000);
});

describe('For sale only in WL', () => {
  it('Burn on sale only through WL', async () => {
    const { workId, editionId, ranks: [rank] } = await createBurn(1, {
      timestamp: new Date('2021-01-01').getTime() / 1000,
      droptimestamp: new Date('2222-02-22').getTime() / 1000,
    });
    const wlId = await whitelistSvc.createWhitelist({
      artworkId: workId,
      editions: [{ id: editionId, price: '1000000000000' }],
      startdate: '2021-01-01',
      enddate: '2222-02-22',
    });
    const query = `INSERT INTO whitelist_member (whitelist_id, eth_addr)
                   VALUES (?, ${wlAccount})`;
    await sql.query(query, [wlId]);
    const res = await fetch(
      `${testConfig.server}/burn/${editionId}/${rank}/purchasetoken`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    const { whitelisted } = await res.json();
    assert.strictEqual(whitelisted, true);
  });
});
