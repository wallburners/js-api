import assert from 'assert';
import fetch from 'node-fetch';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import sql from '../../utils/db.js';
import web3 from '../../utils/web3.js';

import testConfig from '../config.js';

import burnSvc from '../../services/BurnService.js';

import ensureWalletCollector from '../helpers/setupAccount.js';
import { login } from '../helpers/login.js';

const thisDirName = path.dirname(fileURLToPath(import.meta.url));
const { abi } = JSON.parse(fs.readFileSync(path.resolve(
  thisDirName,
  '..',
  '..',
  'Wallburners.json',
)));

describe('2ndary sale elsewhere', () => {
  it('New burn gets resold on another marketplace', async () => {
    const editionId = 2;
    const [, , buyer] = await web3.eth.getAccounts();
    await ensureWalletCollector(buyer);
    const newRank = await burnSvc.createBurn(editionId);
    await burnSvc.onSale(editionId, newRank, 2000000000000, null);
    const { authHeader } = await login(buyer);
    const res = await fetch(
      `${testConfig.server}/burn/2/${newRank}/purchasetoken`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const { contractaddr, params } = await res.json();
    const tokenId = params[0];
    const contract = new web3.eth.Contract(abi, contractaddr);
    const buyCall = contract.methods.buyAtPrice(...params);
    let gasEstimate = await buyCall.estimateGas({
      from: buyer,
      value: 2000000000000,
    });
    await buyCall.send({
      from: buyer,
      value: 2000000000000,
      gas: gasEstimate,
    });
    let rows = { length: 0 };
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT collector.eth_addr dbOwner, wei_price FROM burn, collector
         WHERE burn.owner_id=collector.id AND nft_id=${tokenId}
         AND wei_price IS NULL`,
      );
    }
    const { address: receiver } = await web3.eth.accounts.create();
    await sql.query(`DELETE FROM collector WHERE eth_addr=${receiver}`);
    const xferInvocation = contract.methods.transferFrom(
      buyer,
      receiver,
      tokenId,
    );
    gasEstimate = await xferInvocation.estimateGas({ from: buyer });
    const xferTx = await xferInvocation.send({
      from: buyer,
      gas: gasEstimate,
    });
    let receipt = null;
    while (receipt === null) {
      // eslint-disable-next-line no-await-in-loop
      receipt = await web3.eth.getTransactionReceipt(xferTx.transactionHash);
      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => { setTimeout(resolve, 50); });
    }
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
  }).timeout(3000);
});
