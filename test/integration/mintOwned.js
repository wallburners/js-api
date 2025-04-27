import assert from 'assert';
import fetch from 'node-fetch';

import sql from '../../utils/db.js';

import burnSvc from '../../services/BurnService.js';
import contractSvc from '../../services/ContractService.js';

import createBurn from '../helpers/createBurn.js';
import { newLoggedInPwdAccount } from '../helpers/login.js';

import testConfig from '../config.js';

describe('Mint burn bought in fiat', () => {
  it('create burn, buy it in fiat then mint it', async () => {
    const { authHeader } = await newLoggedInPwdAccount();
    const { editionId, ranks: [rank] } = await createBurn();
    const contractInfo = await contractSvc.getContractByEdition(editionId);
    const pnftContract = await contractInfo.smartContract();
    const account = await pnftContract.createAccount();
    const [,,,, donator] = await pnftContract.getAccounts();
    await pnftContract.sendTransaction({
      from: donator,
      to: account.address,
      value: pnftContract.toWei('1', 'milliether'),
    });
    // .01 ETH
    await burnSvc.onSale(editionId, 1, '10000000000000000', null);
    let res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const {
      eurocentprice,
      purchasetoken,
    } = await res.json();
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
    let [rows] = await sql.query(
      'SELECT * FROM burn_purchase WHERE edition_id=? AND rank=?',
      [editionId, rank],
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].currency, 'EUR');
    res = await fetch(`${testConfig.server}/collector/attachwallet`, {
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    const { challenge } = await res.json();
    const { signature } = await pnftContract.sign(
      challenge,
      account.privateKey,
    );
    res = await fetch(`${testConfig.server}/collector/attachwallet`, {
      method: 'patch',
      body: JSON.stringify({ challenge, signature }),
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    res = await fetch(
      `${testConfig.server}/burn/${editionId}/${rank}/mint`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const { params } = await res.json();
    assert.strictEqual(params[1], 0);
    assert.strictEqual(params[4], '0');
    const [tokenId] = params;
    const contractMethods = pnftContract.methods;
    const contractAddress = pnftContract.address;
    const buyCall = contractMethods.buyAtPrice(...params);
    const gasEstimate = await buyCall.estimateGas({
      from: account.address,
      value: 0,
    });
    const tx = {
      from: account.address,
      to: contractAddress,
      gas: gasEstimate,
      gasPrice: await pnftContract.getGasPrice(),
      data: buyCall.encodeABI(),
    };
    const signedTx = await pnftContract.signTransaction(
      tx,
      account.privateKey,
    );
    const sentTx = await pnftContract.sendSignedTransaction(
      signedTx.rawTransaction,
    );
    const rcpt = await pnftContract.getTransactionReceipt(
      sentTx.transactionHash,
    );
    assert.strictEqual(rcpt.logs.length, 2);
    assert.strictEqual(rcpt.status, 1n);
    const newOwner = await contractMethods.ownerOf(tokenId).call();
    assert.strictEqual(newOwner, account.address);
    // Leave enough time for changes to propagate from blockchain to DB.
    await new Promise((resolve) => { setTimeout(resolve, 1000); });
    [rows] = await sql.query(
      'SELECT * FROM burn_purchase WHERE edition_id=? AND rank=?',
      [editionId, rank],
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].currency, 'EUR');
  }).timeout(6000);
});
