import fetch from 'node-fetch';
import assert from 'assert';

import sql from '../../utils/db.js';
import web3 from '../../utils/web3.js';

import config from '../../config.js';

import Burn from '../../models/Burn.js';
import editionSvc from '../../services/EditionService.js';
import artworkSvc from '../../services/ArtworkService.js';
import burnSvc from '../../services/BurnService.js';
import collectorSvc from '../../services/CollectorService.js';

import testConf from '../config.js';

const [wbr] = await web3.eth.getAccounts();
describe('Mint a burn to a non-existing account', () => {
  before(async () => {
    const BURN_OP_ROLE = await web3.WBR.methods.BURN_OPERATOR_ROLE().call();
    const burnOp = await web3.eth.accounts.privateKeyToAccount(
      config.eth.burn_op_private_key_hex,
    );
    await web3.WBR.methods.grantRole(BURN_OP_ROLE, burnOp.address).send({
      from: wbr,
    });
  });

  it('mints a burn then create account', async () => {
    const editionId = 2;
    const { address: receiver } = await web3.eth.accounts.create();
    await sql.query(`DELETE FROM collector WHERE eth_addr=${receiver}`);
    let work = await editionSvc.getEditionInfo(editionId);
    work = await artworkSvc.getArtworkById(work.id);
    const totalBefore = work.editions.reduce((tmp, e) => tmp + e.total, 0);
    const leftBefore = work.editions.reduce((tmp, e) => tmp + e.left, 0);
    const newRank = await burnSvc.createBurn(editionId);
    const mintInvocation = web3.WBR.methods.mint(editionId, newRank);
    let gasEstimate = await mintInvocation.estimateGas({ from: wbr });
    const mintTx = await mintInvocation.send({ from: wbr, gas: gasEstimate });
    let receipt = null;
    while (receipt === null) {
      // eslint-disable-next-line no-await-in-loop
      receipt = await web3.eth.getTransactionReceipt(mintTx.transactionHash);
    }
    const tokenId = Burn.toBurnId(editionId, parseInt(newRank, 10));
    const xferInvocation = web3.WBR.methods.transferFrom(
      wbr,
      receiver,
      tokenId,
    );
    gasEstimate = await xferInvocation.estimateGas({ from: wbr });
    const xferTx = await xferInvocation.send({ from: wbr, gas: gasEstimate });
    receipt = null;
    while (receipt === null) {
      // eslint-disable-next-line no-await-in-loop
      receipt = await web3.eth.getTransactionReceipt(xferTx.transactionHash);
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
  });
});
