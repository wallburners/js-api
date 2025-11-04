import assert from 'assert';
import fetch from 'node-fetch';

import sql from '../../utils/db.js';
import { PNFTContract } from '../../utils/ethers.js';

import testConfig from '../config.js';

import burnSvc from '../../services/BurnService.js';
import contractSvc from '../../services/ContractService.js';

import ensureWalletCollector from '../helpers/setupAccount.js';
import { login } from '../helpers/login.js';

describe('2ndary sale elsewhere', () => {
  it('New burn gets resold on another marketplace', async () => {
    const editionId = 2;
    const contractInfo = await contractSvc.getContractByEdition(editionId);
    const contract = await contractInfo.smartContract();
    const [, , buyer] = await contract.getSigners();
    const buyerAddr = await buyer.getAddress();
    await ensureWalletCollector(buyerAddr);
    const newRank = await burnSvc.createBurn(editionId);
    await burnSvc.onSale(editionId, newRank, 2000000000000, null, null);
    const { authHeader } = await login(buyer);
    const res = await fetch(
      `${testConfig.server}/burn/2/${newRank}/purchasetoken`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const { contractaddr, params } = await res.json();
    const tokenId = params[0];
    const pnftC = await PNFTContract.create(
      'http://localhost:8545',
      contractaddr,
    );
    const buyTx = await pnftC.connect(buyer).buyAtPrice(...params, {
      value: 2000000000000,
    });
    await buyTx.wait();
    let rows = { length: 0 };
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT collector.eth_addr dbOwner, wei_price FROM burn, collector
         WHERE burn.owner_id=collector.id AND nft_id=${tokenId}
         AND wei_price IS NULL`,
      );
    }
    const { address: receiver } = await contract.createSigner();
    await sql.query(`DELETE FROM collector WHERE eth_addr=${receiver}`);
    const xferTx = await pnftC.connect(buyer).transferFrom(
      buyer,
      receiver,
      tokenId,
    );
    await xferTx.wait();
    rows = { length: 0 };
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        'SELECT eth_addr FROM pending_owner WHERE edition_id=? AND rank=?',
        [editionId, newRank],
      );
    }
    assert.strictEqual(
      rows[0].eth_addr.toString('hex'),
      receiver.slice(2).toLowerCase(),
    );
    [rows] = await sql.query(
      'SELECT owner_id FROM burn WHERE edition_id=? AND rank=?',
      [editionId, newRank],
    );
    assert.strictEqual(rows[0].owner_id, null);
  }).timeout(6000);
});
