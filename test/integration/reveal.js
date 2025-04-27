import assert from 'assert';
import fetch from 'node-fetch';

import sql from '../../utils/db.js';

import revealSvc from '../../services/RevealService.js';
import contractSvc from '../../services/ContractService.js';

import createBurnToReveal from '../helpers/createBurnToReveal.js';
import { login } from '../helpers/login.js';

import testConfig from '../config.js';

describe('External transfer of unrevealed burn', () => {
  it('mint, xfer by smart contract to non-collector then reveal', async () => {
    const {
      workId,
      editionId,
      nftIds,
      ranks,
    } = await createBurnToReveal();
    const contractInfo = await contractSvc.getContractByEdition(editionId);
    const contract = await contractInfo.smartContract();
    const contractMethods = contract.methods;
    const [, buyer] = await contract.getAccounts();
    const randomGuy = (await contract.createAccount()).address;
    const { authHeader } = await login(buyer);
    await sql.query(
      `UPDATE artwork
       SET reveal_date="2122-10-01", prereveal_wei_price=1000000000000
       WHERE id=?`,
      [workId],
    );
    const res = await fetch(
      `${testConfig.server}/burnpurchasetoken/${workId}`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const { params } = await res.json();
    const buyCall = contractMethods.buyAtPrice(...params);
    const gasEstimate = await buyCall.estimateGas({
      from: buyer,
      value: 1000000000000,
    });
    await buyCall.send({
      from: buyer,
      value: 1000000000000,
      gas: gasEstimate,
    });
    let newOwner = await contractMethods.ownerOf(nftIds[0]).call();
    await contractMethods.safeTransferFrom(
      buyer,
      randomGuy,
      nftIds[0],
    ).send({ from: buyer });
    newOwner = await contractMethods.ownerOf(nftIds[0]).call();
    assert.strictEqual(newOwner, randomGuy);
    let dbOwner = null;
    let rows;
    while (dbOwner === null) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT owner_eth_addr dbOwner, owner_id FROM pending_burn
         WHERE nft_id=${nftIds[0]} AND owner_eth_addr <> ${buyer}`,
      );
      if (rows.length > 0) {
        dbOwner = rows[0].dbOwner;
      }
    }
    dbOwner = `0x${dbOwner.toString('hex')}`;
    assert.strictEqual(dbOwner, randomGuy.toLowerCase());
    assert.strictEqual(rows[0].owner_id, null);
    await revealSvc.revealArtwork(workId);
    [rows] = await sql.query(
      `SELECT edition_id, rank, owner_id
       FROM burn WHERE nft_id = ${nftIds[0]}
       AND contract_id=?`,
      [contractInfo.id],
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].owner_id, null);
    assert.strictEqual(rows[0].edition_id.toString(), editionId);
    assert.strictEqual(rows[0].rank, ranks[0]);
    [rows] = await sql.query(
      'SELECT eth_addr FROM pending_owner WHERE edition_id=? AND rank=?',
      [editionId, ranks[0]],
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(
      `0x${rows[0].eth_addr.toString('hex')}`,
      randomGuy.toLowerCase(),
    );
    [rows] = await sql.query(
      `SELECT owner_eth_addr
       FROM pending_burn WHERE nft_id = ${nftIds[0]}
       AND contract_id=?`,
      [contractInfo.id],
    );
    assert.strictEqual(rows.length, 0);
  }).timeout(4000);
});

describe('Unrevealed burn', () => {
  it('getting my burns', async () => {
    const contractInfo = await contractSvc.getContractByDns('wallburners.art');
    const contract = await contractInfo.smartContract();
    const owner = await contract.createAccount();
    const { authHeader } = await login(owner);
    const { workId } = await createBurnToReveal(
      contractInfo.id,
      {},
      owner.address,
    );
    const res = await fetch(
      `${testConfig.server}/myburns`,
      { headers: { Authorization: authHeader } },
    );
    assert.strictEqual(res.status, 200);
    const { works: [myBurn] } = await res.json();
    assert.strictEqual(myBurn.editions[0].id, '00');
    assert.strictEqual(myBurn.id, workId);
    assert.match(myBurn.img, /https:.*\/unrevealed\/.*-list.webp/);
  }).timeout(4000);
});
