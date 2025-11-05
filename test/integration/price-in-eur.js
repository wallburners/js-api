import assert from 'assert';
import fetch from 'node-fetch';

import sql from '../../utils/db.js';

import burnSvc from '../../services/BurnService.js';
import tagSvc from '../../services/TagService.js';
import whitelistSvc from '../../services/WhitelistService.js';
import contractSvc from '../../services/ContractService.js';

import createBurn from '../helpers/createBurn.js';
import createBurnToReveal from '../helpers/createBurnToReveal.js';
import { newLoggedInPwdAccount, login } from '../helpers/login.js';

import config from '../../config.js';

import testConfig from '../config.js';

const { id, authHeader } = await newLoggedInPwdAccount();

describe('Purchase burns in fiat with prices set in fiat', () => {
  it('create burn and set price in EUR only', async () => {
    const { editionId, ranks: [rank] } = await createBurn();
    // .01 ETH
    await burnSvc.onSale(editionId, 1, null, 1969, null);
    const res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const {
      eurocentprice,
      pricetag,
      pricetageuro,
    } = await res.json();
    assert.strictEqual(eurocentprice, 1969);
    assert.match(pricetageuro, /^19\.69 €$/);
    //  Mas precision for ETH is 6 digits
    assert.match(pricetag, /^0\.[0-9]{2,6} ETH$/);
    const ethPrice = Number(pricetag.replace('ETH', ''));
    assert.ok(ethPrice > 0.001, 'Bug or ETH >20k€');
    assert.ok(ethPrice < 0.1, 'Bug or ETH <200€');
  });

  it('create burn and buy it in EUR', async () => {
    const { editionId, ranks: [rank] } = await createBurn();
    // .01 ETH
    await burnSvc.onSale(editionId, 1, '10000000000000000', 1969, null);
    let res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const {
      eurocentprice,
      pricetag,
      pricetageuro,
      whitelisted,
      purchasetoken,
    } = await res.json();
    assert.strictEqual(whitelisted, false);
    assert.strictEqual(eurocentprice, 1969);
    assert.ok(purchasetoken.length > 40);
    assert.match(pricetag, /^0\.01 ETH$/);
    assert.match(pricetageuro, /^19\.69 €$/);
    res = await fetch(`${testConfig.server}/purchase/square/payment`, {
      method: 'POST',
      body: JSON.stringify({
        eurocentprice,
        sourceid: 'cnon:card-nonce-ok',
        purchasetoken,
      }),
      headers: {
        Authorization: authHeader,
        'Content-type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    const [[{ owner_id: ownerId, nft_id: nftId }]] = await sql.query(
      'SELECT owner_id, nft_id FROM burn WHERE edition_id=? AND rank=?',
      [editionId, rank],
    );
    assert.strictEqual(ownerId, id);
    assert.strictEqual(nftId, null);
    const [[{
      eur_cent_price: dbEuroCentPrice,
      invoice_id: invoiceId,
    }]] = await sql.query(
      `SELECT eur_cent_price, invoice_id
       FROM burn_purchase WHERE edition_id=? AND rank=?`,
      [editionId, rank],
    );
    assert.strictEqual(dbEuroCentPrice, eurocentprice);
    assert.strictEqual(invoiceId, null);
    res = await fetch(
      `${testConfig.server}/edition/${editionId}`,
    );
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.pricetag, undefined);
    assert.strictEqual(body.editions[0].burns[0].status, 'not-for-sale');
  }).timeout(4000);

  it('create unrevealed burn with EUR price and buy it in fiat', async () => {
    const { workId } = await createBurnToReveal(
      1,
      { prerevealeurcentprice: '1969' },
    );
    let res = await fetch(
      `${testConfig.server}/purchase/square/unrevealed/token/${workId}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const {
      locationid,
      applicationid,
      eurocentprice,
      pricetageuro,
      whitelisted,
      purchasetoken,
    } = await res.json();
    assert.strictEqual(locationid, config.payment.square.locationId);
    assert.strictEqual(applicationid, config.payment.square.applicationId);
    assert.strictEqual(whitelisted, false);
    assert.match(pricetageuro, /^19.69 €$/);
    assert.ok(purchasetoken.length > 40);
    res = await fetch(`${testConfig.server}/purchase/square/payment`, {
      method: 'POST',
      body: JSON.stringify({
        eurocentprice,
        sourceid: 'cnon:card-nonce-ok',
        purchasetoken,
      }),
      headers: {
        Authorization: authHeader,
        'Content-type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    const [[{ owner_id: ownerId, owner_eth_addr: ethAddr }]] = await sql.query(
      `SELECT owner_id, owner_eth_addr FROM pending_burn
       WHERE artwork_id=? AND artwork_rank=1`,
      [workId],
    );
    assert.strictEqual(ownerId, id);
    assert.strictEqual(ethAddr, null);
  }).timeout(3000);

  it('create whitelisted burn with EUR price', async () => {
    const {
      authHeader: authHeaderWL,
      id: wlAccountId,
    } = await newLoggedInPwdAccount();
    const {
      id: notWLAccountId,
    } = await newLoggedInPwdAccount();

    const {
      workId: artworkId,
      editionId, ranks: [rank],
    } = await createBurn(1, {
      timestamp: new Date('2021-01-01').getTime() / 1000,
      droptimestamp: new Date('2222-02-22').getTime() / 1000,
    });
    const tag = `wl${Date.now()}`;
    const publicPriceEurCent = 2134;
    const wlPriceEurCent = 1235;
    await tagSvc.addArtworkTag(artworkId, tag);
    await burnSvc.onSale(editionId, rank, null, publicPriceEurCent, null);
    const wlId = await whitelistSvc.createWhitelist({
      artworkId,
      editions: [{ id: editionId, eurcentprice: wlPriceEurCent }],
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
      `${testConfig.server}/tags/${tag}/works`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    const { works } = await res.json();
    assert.strictEqual(works.length, 1);
    assert.strictEqual(works[0].id, artworkId);
    assert.strictEqual(works[0].whitelisted, true);
    res = await fetch(
      `${testConfig.server}/work/${artworkId}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    let work = await res.json();
    assert.strictEqual(work.id, artworkId);
    assert.strictEqual(work.droptimestamp, undefined);
    assert.strictEqual(work.editions[0].total, 1);
    assert.strictEqual(work.whitelisted, true);
    assert.strictEqual(work.pricetageuro, '12.35 €');
    res = await fetch(
      `${testConfig.server}/edition/${editionId}`,
      { headers: { Authorization: authHeaderWL } },
    );
    assert.strictEqual(res.status, 200);
    work = await res.json();
    assert.strictEqual(work.id, artworkId);
    assert.strictEqual(work.droptimestamp, undefined);
    assert.strictEqual(work.whitelisted, true);
    assert.strictEqual(work.pricetageuro, '12.35 €');
  }).timeout(10000);

  it('Infinite supply in EUR gets applied after purchase', async () => {
    const infiniteSupplyEurCentPrice = 1970;
    const { editionId, ranks: [rank] } = await createBurn();
    const contractInfo = await contractSvc.getContractByEdition(editionId);
    const contract = await contractInfo.smartContract();
    const buyer = (await contract.getSigners())[1];
    const buyerAddr = await buyer.getAddress();
    let [res] = await sql.query(
      `UPDATE edition SET infinite_supply_eur_cent_price=?
       WHERE edition.id=?`,
      [infiniteSupplyEurCentPrice, editionId],
    );
    assert.strictEqual(res.affectedRows, 1);
    // .01 ETH
    await burnSvc.onSale(editionId, 1, '10000000000000000', null, null);

    const { authHeader: authHeaderBuyer } = await login(buyer);
    res = await fetch(
      `${testConfig.server}/burn/${editionId}/${rank}/purchasetoken`,
      { headers: { Authorization: authHeaderBuyer } },
    );
    assert.strictEqual(res.status, 200);
    const {
      tokenId: burnId,
      params,
    } = await res.json();
    const buyTx = await contract.connect(buyer).buyAtPrice(
      ...params,
      { value: params[1] },
    );
    const buyRcpt = await buyTx.wait();
    assert.strictEqual(buyRcpt.status, 1);
    let rows = { length: 0 };
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT collector.eth_addr dbOwner, wei_price
         FROM burn, collector
         WHERE burn.owner_id=collector.id AND nft_id=${burnId}
         AND wei_price IS NULL`,
      );
    }
    const dbOwner = `0x${rows[0].dbOwner.toString('hex')}`;
    assert.strictEqual(dbOwner, buyerAddr.toLowerCase());
    const [[row]] = await sql.query(
      `SELECT eur_cent_price, wei_price
       FROM burn WHERE edition_id=? AND rank=2`,
      [editionId],
    );
    //  Created one line
    assert.strictEqual(row.wei_price, null);
    assert.strictEqual(row.eur_cent_price, infiniteSupplyEurCentPrice);
  });
});
