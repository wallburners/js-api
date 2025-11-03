import assert from 'assert';
import path from 'path';
import fs from 'fs';
import fetch from 'node-fetch';
import { spawnSync } from 'child_process';

import sql from '../../utils/db.js';

import config from '../../config.js';

import Burn from '../../models/Burn.js';

import imgSvc from '../../services/ImgService.js';
import burnSvc from '../../services/BurnService.js';
import contractSvc from '../../services/ContractService.js';

import createBurn from '../helpers/createBurn.js';
import { newLoggedInPwdAccount } from '../helpers/login.js';
import hashfile from '../helpers/hashfile.js';

import testConfig from '../config.js';

describe('Burn with specific image minted by owner', () => {
  it('create burn, assign owner and let him mint it', async () => {
    const { id, authHeader } = await newLoggedInPwdAccount();
    const { editionId, ranks: [,, rank] } = await createBurn(3);
    const contractInfo = await contractSvc.getContractByEdition(editionId);
    const contract = await contractInfo.smartContract();
    const account = await contract.createSigner();
    const accountAddr = await account.getAddress();
    const [,,,, donator] = await contract.getSigners();
    const giftTx = await contract.sendTransaction({
      from: donator,
      to: account,
      value: testConfig.oneMilliEther,
    });
    await giftTx.wait();
    // .01 ETH
    await burnSvc.onSale(editionId, 1, '10000000000000000', null, null);
    await sql.query(
      'UPDATE burn SET owner_id=? WHERE edition_id=? AND rank=?',
      [id, editionId, rank],
    );
    let res = await fetch(`${testConfig.server}/collector/attachwallet`, {
      headers: { Authorization: authHeader },
    });
    assert.strictEqual(res.status, 200);
    const { challenge } = await res.json();
    const { signature } = await contract.sign(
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
    await imgSvc.setEditionImg(
      editionId,
      fs.createReadStream(path.join('sample-assets', 'red-tfm.png')),
    );
    spawnSync(
      'node',
      ['scripts/setBurnImg.js', editionId, rank, 'sample-assets/blue-tfm.jpg'],
      { stdio: 'inherit' },
    );
    res = await fetch(
      `${testConfig.server}/burn/${editionId}/${rank}/mint`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const { params } = await res.json();
    // Simulate a mint received by another js-api
    await sql.query(
      `UPDATE burn SET nft_id=${Burn.toBurnId(editionId, rank)}, contract_id=?
       WHERE edition_id=? AND rank=?`,
      [contractInfo.id, editionId, rank],
    );
    const [tokenId] = params;
    const buyTx = await contract.connect(account).buyAtPrice(...params, {
      value: 0,
    });
    const rcpt = await buyTx.wait();
    assert.strictEqual(rcpt.logs.length, 2);
    assert.strictEqual(rcpt.status, 1);
    const newOwner = await contract.ownerOf(tokenId);
    assert.strictEqual(newOwner, accountAddr);
    // Leave enough time for changes to propagate from blockchain to DB.
    await new Promise((resolve) => { setTimeout(resolve, 1000); });
    const burnFolder = path.join(config.asset.folder, 'img', 'burn', editionId);
    const burnImg = path.join(burnFolder, `${rank}.webp`);
    const hash = await hashfile(burnImg);
    assert.strictEqual(
      hash,
      'b115202a7beaa26fa5ca669d708692733a321921137ec93bfe9f6a4fd6477b44',
    );
  }).timeout(7000);
});
