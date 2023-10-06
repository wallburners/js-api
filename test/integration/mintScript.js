import assert from 'assert';
import { spawnSync } from 'child_process';

import config from '../../config.js';

import web3 from '../../utils/web3.js';

import createBurn from '../helpers/createBurn.js';
import ensureWalletCollector from '../helpers/setupAccount.js';

import testConfig from '../config.js';

describe('MintTo script', () => {
  it('creates burn and air drop it to someone', async () => {
    const { workId, editionId, ranks: [rank] } = await createBurn();
    const account = await web3.eth.accounts.create().address;
    const collId = await ensureWalletCollector(account);
    spawnSync(
      'node',
      ['scripts/mintTo.js', account, editionId, rank],
      { stdio: 'inherit' },
    );
    const res = await fetch(`${testConfig.server}/collector/${collId}/works`);
    assert.strictEqual(res.status, 200);
    const work = await res.json();
    assert.strictEqual(work.works[0].id, workId);
    assert.strictEqual(work.works[0].collectors.length, 1);
    assert.strictEqual(work.works[0].collectors[0].id, collId);
  }).timeout(7000);
});

describe('TransferTo script', () => {
  it('creates minted burn and transfer it to someone', async () => {
    const from = web3.eth.accounts.privateKeyToAccount(
      config.eth.burn_op_private_key_hex,
    ).address;
    const { workId, editionId, ranks: [rank] } = await createBurn();
    const contractMethods = web3.PNFT[1].methods;
    const mintInvocation = contractMethods.mint(editionId, rank);
    const gasEstimate = await mintInvocation.estimateGas({ from });
    const tx = {
      from,
      to: web3.PNFT[1].options.address,
      gas: gasEstimate,
      data: mintInvocation.encodeABI(),
    };
    const signTx = await web3.eth.accounts.signTransaction(
      tx,
      config.eth.burn_op_private_key_hex,
    );
    const mintTx = await web3.eth.sendSignedTransaction(signTx.rawTransaction);
    let receipt = null;
    while (receipt === null) {
      // eslint-disable-next-line no-await-in-loop
      receipt = await web3.eth.getTransactionReceipt(mintTx.transactionHash);
    }
    const account = await web3.eth.accounts.create().address;
    const collId = await ensureWalletCollector(account);
    spawnSync(
      'node',
      ['scripts/transferTo.js', account, editionId, rank],
      { stdio: 'inherit' },
    );
    const res = await fetch(`${testConfig.server}/collector/${collId}/works`);
    assert.strictEqual(res.status, 200);
    const work = await res.json();
    assert.strictEqual(work.works[0].id, workId);
    assert.strictEqual(work.works[0].collectors.length, 1);
    assert.strictEqual(work.works[0].collectors[0].id, collId);
  }).timeout(5000);
});
