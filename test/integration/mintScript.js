import assert from 'assert';
import { spawnSync } from 'child_process';

import config from '../../config.js';

import contractSvc from '../../services/ContractService.js';

import createBurn from '../helpers/createBurn.js';
import ensureWalletCollector from '../helpers/setupAccount.js';

import testConfig from '../config.js';

describe('MintTo script', () => {
  it('creates burn and air drop it to someone', async () => {
    const { workId, editionId, ranks: [rank] } = await createBurn();
    const contractInfo = await contractSvc.getContractByEdition(editionId);
    const pnftContract = await contractInfo.smartContract();
    const account = await (await pnftContract.createSigner()).getAddress();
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
    const { workId, editionId, ranks: [rank] } = await createBurn();
    const contractInfo = await contractSvc.getContractByEdition(editionId);
    const pnftContract = await contractInfo.smartContract();
    const from = (await pnftContract.privateKeyToSigner(
      `0x${config.eth.burn_op_private_key_hex}`,
    ));
    const mintTx = await pnftContract.connect(from).mint(editionId, rank);
    await mintTx.wait();
    const account = await (await pnftContract.createSigner()).getAddress();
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
