import assert from 'assert';
import fetch from 'node-fetch';

import sql from '../../utils/db.js';

import Burn from '../../models/Burn.js';

import burnSvc from '../../services/BurnService.js';
import editionSvc from '../../services/EditionService.js';
import contractSvc from '../../services/ContractService.js';

import ensureWalletCollector from '../helpers/setupAccount.js';
import createBurn from '../helpers/createBurn.js';
import { newLoggedInPwdAccount, login } from '../helpers/login.js';

import testConfig from '../config.js';

const infiniteSupplyPrice = '1970000000000000000';

describe('infinite supply', () => {
  it('blockchain purchase', async () => {
    const { editionId, ranks: [rank] } = await createBurn();
    const contractInfo = await contractSvc.getContractByEdition(editionId);
    const contract = await contractInfo.smartContract();
    const buyer = (await contract.getSigners())[1];
    const buyerAddr = await buyer.getAddress();
    let [res] = await sql.query(
      `UPDATE edition SET infinite_supply_wei_price=?
       WHERE edition.id=?`,
      [infiniteSupplyPrice, editionId],
    );
    assert.strictEqual(res.affectedRows, 1);
    // .01 ETH
    await burnSvc.onSale(editionId, 1, '10000000000000000', null, null);

    const { authHeader } = await login(buyer);
    res = await fetch(
      `${testConfig.server}/burn/${editionId}/${rank}/purchasetoken`,
      { headers: { Authorization: authHeader } },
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
        `SELECT collector.eth_addr dbOwner, wei_price FROM burn, collector
         WHERE burn.owner_id=collector.id AND nft_id=${burnId}
         AND wei_price IS NULL`,
      );
    }
    const dbOwner = `0x${rows[0].dbOwner.toString('hex')}`;
    assert.strictEqual(dbOwner, buyerAddr.toLowerCase());
    assert.strictEqual(rows[0].wei_price, null);
    const [[row]] = await sql.query(
      `SELECT COUNT(*) cnt, MIN(wei_price) wei_price
       FROM burn WHERE edition_id=?`,
      [editionId],
    );
    //  Created one line
    assert.strictEqual(row.cnt, 2);
    assert.strictEqual(row.wei_price, infiniteSupplyPrice);
  });

  it('fiat purchase', async () => {
    const { editionId, ranks: [rank] } = await createBurn();
    const { id, authHeader } = await newLoggedInPwdAccount();
    let [res] = await sql.query(
      `UPDATE edition SET infinite_supply_wei_price=?
       WHERE edition.id=?`,
      [infiniteSupplyPrice, editionId],
    );
    assert.strictEqual(res.affectedRows, 1);
    // .01 ETH
    await burnSvc.onSale(editionId, 1, '10000000000000000', null, null);
    res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const {
      eurocentprice,
      whitelisted,
      purchasetoken,
    } = await res.json();
    assert.strictEqual(whitelisted, false);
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
    const [[row]] = await sql.query(
      `SELECT COUNT(*) cnt, MIN(wei_price) wei_price
       FROM burn WHERE edition_id=?`,
      [editionId],
    );
    //  Created one line
    assert.strictEqual(row.cnt, 2);
    assert.strictEqual(row.wei_price, infiniteSupplyPrice);
  }).timeout(4000);

  it('mints a burn to non-existing account', async () => {
    const { editionId, ranks: [rank] } = await createBurn();
    const [res] = await sql.query(
      `UPDATE edition SET infinite_supply_wei_price=?
       WHERE edition.id=?`,
      [infiniteSupplyPrice, editionId],
    );
    assert.strictEqual(res.affectedRows, 1);
    const contractInfo = await contractSvc.getContractByEdition(editionId);
    const contract = await contractInfo.smartContract();
    const [contractOwner] = await contract.getSigners();
    const contractOwnerAddr = await contractOwner.getAddress();
    await ensureWalletCollector(contractOwnerAddr);
    const { address: receiver } = await contract.createSigner();
    const mintTx = await contract.connect(contractOwner).mint(editionId, rank);
    await mintTx.wait();
    let rows = { length: 0 };
    //  Wait for propagation to DB before launching the transfer to avoid
    // race conditions.
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT owner_id FROM burn WHERE edition_id=? AND rank=?
         AND owner_id IS NOT NULL`,
        [editionId, rank],
      );
    }
    const tokenId = Burn.toBurnId(editionId, parseInt(rank, 10));
    const xferTx = await contract.connect(contractOwner).transferFrom(
      contractOwner,
      receiver,
      tokenId,
    );
    await xferTx.wait();
    rows = { length: 0 };
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        'SELECT eth_addr FROM pending_owner WHERE edition_id=? AND rank=?',
        [editionId, rank],
      );
    }
    assert.strictEqual(
      rows[0].eth_addr.toString('hex'),
      receiver.slice(2).toLowerCase(),
    );
    [rows] = await sql.query(
      'SELECT owner_id FROM burn WHERE edition_id=? AND rank=?',
      [editionId, rank],
    );
    assert.strictEqual(rows[0].owner_id, null);
    const editionInfo = await editionSvc.getEditionInfo(editionId, rank);
    const [burn] = editionInfo.editions[0].burns;
    const nm = receiver.toLowerCase();
    assert.strictEqual(burn.collector.name.toLowerCase(), nm);
    const [[row]] = await sql.query(
      `SELECT COUNT(*) cnt, MIN(wei_price) wei_price
       FROM burn WHERE edition_id=?`,
      [editionId],
    );
    //  Created one line
    assert.strictEqual(row.cnt, 2);
    assert.strictEqual(row.wei_price, infiniteSupplyPrice);
  });
});
