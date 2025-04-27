import fetch from 'node-fetch';
import assert from 'assert';

import sql from '../../utils/db.js';

import Burn from '../../models/Burn.js';
import editionSvc from '../../services/EditionService.js';
import artworkSvc from '../../services/ArtworkService.js';
import burnSvc from '../../services/BurnService.js';
import collectorSvc from '../../services/CollectorService.js';
import contractSvc from '../../services/ContractService.js';

import testConf from '../config.js';

const [wbr] = await (async () => {
  const contractInfo = await contractSvc.getContractByDns('wallburners.art');
  const contract = await contractInfo.smartContract();
  return contract.getAccounts();
})();

describe('Mint a burn to a non-existing account', () => {
  it('mints a burn then create account', async () => {
    const editionId = 2;
    let work = await editionSvc.getEditionInfo(editionId);
    work = await artworkSvc.getArtworkById(work.id);
    const totalBefore = work.editions.reduce((tmp, e) => tmp + e.total, 0);
    const leftBefore = work.editions.reduce((tmp, e) => tmp + e.left, 0);
    const newRank = await burnSvc.createBurn(editionId);
    const contractInfo = await contractSvc.getContractByEdition(editionId);
    const contract = await contractInfo.smartContract();
    const { address: receiver } = await contract.createAccount();
    await sql.query(`DELETE FROM collector WHERE eth_addr=${receiver}`);
    const contractMethods = contract.methods;
    const mintInvocation = contractMethods.mint(editionId, newRank);
    let gasEstimate = await mintInvocation.estimateGas({ from: wbr });
    const mintTx = await mintInvocation.send({ from: wbr, gas: gasEstimate });
    let receipt = null;
    while (receipt === null) {
      // eslint-disable-next-line no-await-in-loop
      receipt = await contract.getTransactionReceipt(mintTx.transactionHash);
    }
    //  Wait for propagation to DB before launching the transfer to avoid
    // race conditions.
    await new Promise((resolve) => { setTimeout(resolve, 1000); });
    const tokenId = Burn.toBurnId(editionId, parseInt(newRank, 10));
    const xferInvocation = contractMethods.transferFrom(
      wbr,
      receiver,
      tokenId,
    );
    gasEstimate = await xferInvocation.estimateGas({ from: wbr });
    const xferTx = await xferInvocation.send({ from: wbr, gas: gasEstimate });
    receipt = null;
    while (receipt === null) {
      // eslint-disable-next-line no-await-in-loop
      receipt = await contract.getTransactionReceipt(xferTx.transactionHash);
    }
    let rows = { length: 0 };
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
    work = await editionSvc.getEditionInfo(editionId);
    let [burn] = work.editions[0].burns.filter((b) => b.rank === newRank);
    const nm = receiver.toLowerCase();
    assert.strictEqual(burn.collector.name.toLowerCase(), nm);
    let response = await fetch(`${testConf.server}/work/${work.id}`);
    work = await response.json();
    [burn] = work.editions.filter((e) => e.id === '2')[0].burns.filter(
      (b) => b.rank === newRank,
    );
    response = await fetch(
      `${testConf.server}/artist/${work.artists[0].id}/works`,
    );
    [work] = (await response.json()).works.filter((w) => w.id === work.id);
    assert.strictEqual(work.total, totalBefore + 1);
    assert.strictEqual(work.left, leftBefore);
    assert.strictEqual(burn.collector.name.toLowerCase(), nm);
    work = await burnSvc.getBurnInfo(editionId, newRank);
    [burn] = work.editions[0].burns;
    assert.strictEqual(burn.collector.name.toLowerCase(), nm);
    // Create collector
    const name = `Mr Robot ${receiver}`;
    const collInfo = await collectorSvc.createCollector({
      name,
      description: { en: 'No bio!' },
      ethAddr: receiver,
      email: `${receiver}@wallburners.art`,
      dns: 'wallburners.art',
    });
    rows = [{ owner_id: null }];
    while (rows[0].owner_id === null) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        'SELECT owner_id, wei_price FROM burn WHERE edition_id=? AND rank=?',
        [editionId, newRank],
      );
    }
    assert.strictEqual(rows[0].owner_id, collInfo.id);
    assert.strictEqual(rows[0].wei_price, null);
    work = await burnSvc.getBurnInfo(editionId, newRank);
    [burn] = work.editions[0].burns;
    assert.strictEqual(burn.collector.name, name);
  }).timeout(6000);
});
