import assert from 'assert';
import fetch from 'node-fetch';

import sql from '../../utils/db.js';

import burnSvc from '../../services/BurnService.js';
import whitelistSvc from '../../services/WhitelistService.js';
import tagSvc from '../../services/TagService.js';
import fiatPriceSvc from '../../services/FiatPriceService.js';
import contractSvc from '../../services/ContractService.js';

import { login, newLoggedInPwdAccount } from '../helpers/login.js';
import createBurnToReveal from '../helpers/createBurnToReveal.js';
import createBurn from '../helpers/createBurn.js';

import testConfig from '../config.js';

const {
  authHeader: authHeaderWL,
  id: wlAccountId,
} = await newLoggedInPwdAccount();
const {
  authHeader: authHeaderNotWL,
  id: notWLAccountId,
} = await newLoggedInPwdAccount();
const publicPrice = '2000000000000000';
const wlPrice = '1000000000000000';
const publicEuroCentPrice = await fiatPriceSvc.getEuroCentPrice(
  publicPrice,
  'ETH',
);
const contractInfo = await contractSvc.getContractByDns('wallburners.art');
const contract = await contractInfo.smartContract();
const accounts = await contract.getSigners();

describe('Purchase a burn', () => {
  let artworkId;
  let editionId;
  let wlId;
  let rank;
  const tag = `wl${Date.now()}`;

  before(async () => {
    ({ workId: artworkId, editionId, ranks: [rank] } = await createBurn(1, {
      timestamp: new Date('2021-01-01').getTime() / 1000,
      droptimestamp: new Date('2222-02-22').getTime() / 1000,
    }));
    await tagSvc.addArtworkTag(artworkId, tag);
    await burnSvc.onSale(editionId, rank, publicPrice, null, null);
    wlId = await whitelistSvc.createWhitelist({
      artworkId,
      editions: [{ id: editionId, price: wlPrice }],
      startdate: '2021-01-01',
      enddate: '2222-02-22',
    });
    const query = `INSERT INTO whitelist_member (whitelist_id, email)
                   VALUES (?, (SELECT email FROM collector WHERE id = ?))`;
    await sql.query(query, [wlId, wlAccountId]);
    await sql.query(
      'UPDATE collector SET email_valid=1 WHERE id IN (?, ?)',
      [wlAccountId, notWLAccountId],
    );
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

  it('Emails not verified do not allow WL', async () => {
    await sql.query(
      'UPDATE collector SET email_valid=0 WHERE id=?',
      [wlAccountId],
    );
    let res = await fetch(
      `${testConfig.server}/tags/${tag}/works`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    const artworkRes = await res.json();
    assert.strictEqual(artworkRes.works.length, 1);
    assert.strictEqual(artworkRes.works[0].id, artworkId);
    assert.strictEqual(artworkRes.works[0].droptimestamp, 7956835200);
    assert.strictEqual(artworkRes.works[0].whitelisted, false);
    res = await fetch(
      `${testConfig.server}/work/${artworkId}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    let artwork = await res.json();
    assert.strictEqual(artwork.id, artworkId);
    assert.strictEqual(artwork.droptimestamp, 7956835200);
    res = await fetch(
      `${testConfig.server}/edition/${editionId}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    artwork = await res.json();
    assert.strictEqual(artwork.id, artworkId);
    assert.strictEqual(artwork.droptimestamp, 7956835200);
    await sql.query(
      'UPDATE collector SET email_valid=1 WHERE id=?',
      [wlAccountId],
    );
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
    await burnSvc.onSale(editionId, rank, publicPrice, null, null);
  });

  it('Try to buy from account in WL twice', async () => {
    let res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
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
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    const {
      eurocentprice,
      pricetag,
      pricetageuro,
      whitelisted,
      purchasetoken,
    } = await res.json();
    assert.ok(eurocentprice > 0.45 * publicEuroCentPrice);
    assert.ok(eurocentprice < 0.55 * publicEuroCentPrice);
    assert.match(pricetag, /^0\.001 ETH$/);
    assert.match(pricetageuro, /^[0-9]\.[0-9]{1,2} €$/);
    assert.strictEqual(whitelisted, true);
    res = await fetch(`${testConfig.server}/purchase/square/payment`, {
      method: 'POST',
      body: JSON.stringify({
        eurocentprice,
        sourceid: 'cnon:card-nonce-ok',
        purchasetoken,
      }),
      headers: {
        Authorization: authHeaderWL,
        'Content-type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    const [[{ owner_id: newOwner }]] = await sql.query(
      'SELECT owner_id FROM burn WHERE edition_id=? AND rank=?',
      [editionId, rank],
    );
    assert.strictEqual(newOwner, wlAccountId);
    // Cannot buy again before it opens to public
    res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 409);
    const [[{ ban_date: banDate }]] = await sql.query(
      `SELECT ban_date FROM whitelist_member WHERE whitelist_id=?
       AND email = (SELECT email FROM collector WHERE id=?)`,
      [wlId, wlAccountId],
    );
    assert.ok(
      banDate.getTime() > (new Date('3333-01-01')).getTime(),
      'Ban date too close',
    );
  }).timeout(3000);
});

describe('Unrevealed burns', () => {
  let workId;
  let editionId;
  let wlId;
  const tag = `uwl${Date.now()}`;

  before(async () => {
    ({
      workId,
      editionId,
    } = await createBurnToReveal(2, { prerevealprice: publicPrice }));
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
      prerevealprice: wlPrice,
      startdate: '2021-01-01',
      enddate: '2222-02-22',
    });
    const query = `INSERT INTO whitelist_member (whitelist_id, email)
                   VALUES (?, (SELECT email FROM collector WHERE id=?))`;
    await sql.query(query, [wlId, wlAccountId]);
  });

  it('Try to buy from account not in WL', async () => {
    const res = await fetch(
      `${testConfig.server}/purchase/square/unrevealed/token/${workId}`,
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
    assert.strictEqual(work.prerevealprice, wlPrice);
    assert.strictEqual(work.pricetag, '0.001 ETH');
    res = await fetch(
      `${testConfig.server}/edition/${editionId}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    work = await res.json();
    assert.strictEqual(work.id, workId);
    assert.strictEqual(work.droptimestamp, undefined);
    assert.strictEqual(work.whitelisted, true);
    assert.strictEqual(work.prerevealprice, wlPrice);
    assert.strictEqual(work.pricetag, '0.001 ETH');
  });

  it('Try to buy from account in WL twice', async () => {
    let res = await fetch(
      `${testConfig.server}/purchase/square/unrevealed/token/${workId}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    res = await fetch(
      `${testConfig.server}/purchase/square/unrevealed/token/${workId}`,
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
      `${testConfig.server}/purchase/square/unrevealed/token/${workId}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    const {
      pricetag,
      pricetageuro,
      whitelisted,
      eurocentprice,
      purchasetoken,
    } = await res.json();
    assert.ok(eurocentprice > 0.49 * publicEuroCentPrice);
    assert.ok(eurocentprice < 0.51 * publicEuroCentPrice);
    assert.match(pricetag, /^0\.001 ETH$/);
    assert.match(pricetageuro, /^[0-9]\.[0-9]{1,2} €$/);
    assert.strictEqual(whitelisted, true);
    res = await fetch(`${testConfig.server}/purchase/square/payment`, {
      method: 'POST',
      body: JSON.stringify({
        eurocentprice,
        sourceid: 'cnon:card-nonce-ok',
        purchasetoken,
      }),
      headers: {
        Authorization: authHeaderWL,
        'Content-type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    const [[{ owner_id: ownerId }]] = await sql.query(
      'SELECT owner_id FROM pending_burn WHERE artwork_id=? AND artwork_rank=2',
      [workId],
    );
    assert.strictEqual(ownerId, wlAccountId);
    await sql.query(
      `UPDATE pending_burn
       SET sale_in_progress_since="2020-02-02"
       WHERE artwork_id=?`,
      [workId],
    );
    // Cannot buy again before it opens to public
    res = await fetch(
      `${testConfig.server}/purchase/square/unrevealed/token/${workId}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 409);
  }).timeout(3000);
});

describe('Account in WL by email AND wallet', () => {
  it('Try to buy from account in WL twice invalidates 2WL', async () => {
    const [, , , , , wlTwice] = accounts;
    const wlTwiceAddr = await wlTwice.getAddress();
    const { authHeader, id: wlTwiceId } = await login(wlTwice);
    const { workId, editionId, ranks: [rank] } = await createBurn(1, {
      timestamp: new Date('2021-01-01').getTime() / 1000,
      droptimestamp: new Date('2222-02-22').getTime() / 1000,
    });
    await burnSvc.onSale(editionId, rank, publicPrice, null, null);
    const wlId = await whitelistSvc.createWhitelist({
      artworkId: workId,
      editions: [{ id: editionId, price: wlPrice }],
      startdate: '2021-01-01',
      enddate: '2222-02-22',
    });
    await sql.query(
      `INSERT INTO whitelist_member (whitelist_id, email)
       VALUES (?, (SELECT email FROM collector WHERE id = ?))`,
      [wlId, wlTwiceId],
    );
    await sql.query(
      `INSERT INTO whitelist_member (whitelist_id, eth_addr)
       VALUES (?, ${wlTwiceAddr})`,
      [wlId],
    );
    const res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const [rows] = await sql.query(
      'SELECT ban_date FROM whitelist_member WHERE whitelist_id=?',
      [wlId],
    );
    assert.strictEqual(rows[0].ban_date.getTime(), rows[1].ban_date.getTime());
    assert.ok(rows[0].ban_date.getTime() > Date.now());
    // 420 is 120s for purchase + 300s for whitelist
    assert.ok(rows[0].ban_date.getTime() < Date.now() + 420 * 1000);
  });

  it('Buy from account with email invalidates WL with eth_addr', async () => {
    const [, , , , , wlTwice] = accounts;
    const wlTwiceAddr = await wlTwice.getAddress();
    const { workId, editionId, ranks: [rank] } = await createBurn(1, {
      timestamp: new Date('2021-01-01').getTime() / 1000,
      droptimestamp: new Date('2222-02-22').getTime() / 1000,
    });
    await burnSvc.onSale(editionId, rank, publicPrice, null, null);
    const wlId = await whitelistSvc.createWhitelist({
      artworkId: workId,
      editions: [{ id: editionId, price: wlPrice }],
      startdate: '2021-01-01',
      enddate: '2222-02-22',
    });
    await sql.query(
      `INSERT INTO whitelist_member (whitelist_id, email, eth_addr)
       VALUES (?, (SELECT email FROM collector WHERE id = ?), ${wlTwiceAddr})`,
      [wlId, wlAccountId],
    );
    const res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    const [rows] = await sql.query(
      'SELECT ban_date FROM whitelist_member WHERE whitelist_id=?',
      [wlId],
    );
    assert.ok(rows[0].ban_date.getTime() > Date.now());
    // 420 is 120s for purchase + 300s for whitelist
    assert.ok(rows[0].ban_date.getTime() < Date.now() + 420 * 1000);
  });
});

describe('For sale only in WL', () => {
  it('Burn on sale only through WL', async () => {
    const { workId, editionId, ranks: [rank] } = await createBurn(1, {
      timestamp: new Date('2021-01-01').getTime() / 1000,
      droptimestamp: new Date('2222-02-22').getTime() / 1000,
    });
    const wlId = await whitelistSvc.createWhitelist({
      artworkId: workId,
      editions: [{ id: editionId, price: wlPrice }],
      startdate: '2021-01-01',
      enddate: '2222-02-22',
    });
    const query = `INSERT INTO whitelist_member (whitelist_id, email)
                   VALUES (?, (SELECT email FROM collector WHERE id = ?))`;
    await sql.query(query, [wlId, wlAccountId]);
    await sql.query(
      'UPDATE collector SET email_valid=1 WHERE id IN (?, ?)',
      [wlAccountId, notWLAccountId],
    );
    let res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    const {
      eurocentprice,
      pricetag,
      pricetageuro,
      whitelisted,
      purchasetoken,
    } = await res.json();
    assert.match(pricetag, /^0\.001 ETH$/);
    assert.match(pricetageuro, /^[0-9]\.[0-9]{1,2} €$/);
    assert.strictEqual(whitelisted, true);
    res = await fetch(`${testConfig.server}/purchase/square/payment`, {
      method: 'POST',
      body: JSON.stringify({
        eurocentprice,
        sourceid: 'cnon:card-nonce-ok',
        purchasetoken,
      }),
      headers: {
        Authorization: authHeaderWL,
        'Content-type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    const [[{ owner_id: newOwner }]] = await sql.query(
      'SELECT owner_id FROM burn WHERE edition_id=? AND rank=?',
      [editionId, rank],
    );
    assert.strictEqual(newOwner, wlAccountId);
  }).timeout(3000);
});
