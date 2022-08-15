import assert from 'assert';
import fetch from 'node-fetch';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import { pipeline } from 'stream/promises';

import sql from '../../utils/db.js';
import web3 from '../../utils/web3.js';

import config from '../../config.js';

import editionSvc from '../../services/EditionService.js';
import burnSvc from '../../services/BurnService.js';
import artworkSvc from '../../services/ArtworkService.js';
import assetSvc from '../../services/AssetService.js';
import collectorSvc from '../../services/CollectorService.js';

import ensureWalletCollector from '../helpers/setupAccount.js';
import { login } from '../helpers/login.js';
import hashfile from '../helpers/hashfile.js';
import createBurnForAccount from '../helpers/createBurnForAccount.js';
import createBurnToReveal from '../helpers/createBurnToReveal.js';

import testConfig from '../config.js';

const thisDirName = path.dirname(fileURLToPath(import.meta.url));
const { abi } = JSON.parse(fs.readFileSync(path.resolve(
  thisDirName,
  '..',
  '..',
  'Wallburners.json',
)));

const CURVE = 'prime256v1';

describe('Purchase a personal NFT and transfer it', () => {
  it('put a burn on sale and buy it without minting', async () => {
    const [,,,,, buyer] = await web3.eth.getAccounts();
    await ensureWalletCollector(buyer, 'perrotin.com');
    const artworkId = await artworkSvc.createArtwork({
      name: 'Artwork for second smart contract',
      rawdescription: { en: 'Work for the other smart contract' },
      timestamp: new Date('2022-01-01').getTime() / 1000,
      contractid: 2,
    });
    const editionId = await editionSvc.createEdition({
      artworkId,
      description: { en: 'any description will do' },
    });
    const newRank = await burnSvc.createBurn(editionId);
    await assetSvc.setAsset(
      editionId,
      'main',
      fs.createReadStream(path.join(
        config.asset.folder,
        'private',
        '2',
        'main.png',
      )),
      true,
    );
    await sql.query(
      'UPDATE burn SET wei_price=2000000000000 WHERE edition_id=? AND rank=?',
      [editionId, newRank],
    );
    const { authHeader } = await login(buyer, 'perrotin.com');
    let res = await fetch(
      `${testConfig.server}/burn/${editionId}/${newRank}/purchasetoken`,
      { headers: { Authorization: authHeader, Host: 'perrotin.com' } },
    );
    assert.strictEqual(res.status, 200);
    const { contractaddr, params } = await res.json();
    const tokenId = params[0];
    const contract = new web3.eth.Contract(abi, contractaddr);
    const buyCall = contract.methods.buyAtPrice(...params);
    const gasEstimate = await buyCall.estimateGas({
      from: buyer,
      value: 2000000000000,
    });
    await buyCall.send({ from: buyer, value: 2000000000000, gas: gasEstimate });
    const newOwner = await contract.methods.ownerOf(tokenId).call();
    assert.strictEqual(newOwner, buyer);
    // Wait to let data propagate through blockchain to DB.
    let rows = { length: 0 };
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT collector.eth_addr dbOwner, wei_price FROM burn, collector
         WHERE burn.owner_id=collector.id AND nft_id=${tokenId}
         AND wei_price IS NULL`,
      );
    }
    [rows] = await sql.query(
      `SELECT collector.eth_addr dbOwner, wei_price FROM burn, collector
       WHERE burn.owner_id=collector.id AND edition_id=? AND rank=?`,
      [editionId, newRank],
    );
    const dbOwner = `0x${rows[0].dbOwner.toString('hex')}`;
    assert.strictEqual(dbOwner, buyer.toLowerCase());
    assert.strictEqual(rows[0].wei_price, null);

    // Transfer it
    res = await fetch(
      `${testConfig.server}/burntransfer/${editionId}/${newRank}`,
      {
        method: 'put',
        headers: { Authorization: authHeader, Host: 'perrotin.com' },
      },
    );
    assert.strictEqual(res.status, 200);
    let body = await res.json();
    assert.strictEqual(body.status, undefined);
    const nonce = body.hostnonce;
    const signed = await web3.eth.sign(nonce, newOwner);
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const appSecret = Buffer.from(config.app.secret_b64, 'base64');
    const appIV = crypto.randomBytes(16);
    const now = Math.round(Date.now() / 1000).toString();
    const cipher = crypto.createCipheriv('aes-256-cbc', appSecret, appIV);
    const appToken = Buffer.concat(
      [appIV, cipher.update(now), cipher.final()],
    ).toString('base64');
    res = await fetch(`${testConfig.server}/burnhost/${editionId}/${newRank}`, {
      method: 'put',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer wbr=${appToken}`,
      },
      body: JSON.stringify({
        signednonce: `${nonce}-${signed}`,
        publickey: `0x${pubKey}`,
        devicename: 'iPhone de Gerard',
      }),
    });
    assert.strictEqual(res.status, 200);
    res = await fetch(
      `${testConfig.server}/burncontent/${editionId}/${newRank}/0x${pubKey}`,
    );
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.exclusivecontents.length, 1);
    assert.strictEqual(
      body.exclusivecontents[0].status,
      'encryption-in-progress',
    );
    let encStatus = '';
    while (encStatus !== 'accessible') {
      // eslint-disable-next-line no-await-in-loop
      res = await fetch(
        `${testConfig.server}/burntransfer/${editionId}/${newRank}`,
      );
      assert.strictEqual(res.status, 200);
      // eslint-disable-next-line no-await-in-loop
      encStatus = (await res.json()).status;
    }
    res = await fetch(
      `${testConfig.server}/burncontent/${editionId}/${newRank}/0x${pubKey}`,
    );
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.exclusivecontents.length, 1);
    const re = new RegExp(
      `^.*/exclusive/${editionId}/${newRank}/0x${pubKey}/.*`,
    );
    const content = body.exclusivecontents[0];
    assert.match(content.url, /^http.*/, 'Starts with http.');
    assert.match(
      content.url,
      re,
      `URL form exclusive/burn/pubKey ${content.url}`,
    );
    assert.match(content.url, /.*main.png$/);
    [rows] = await sql.query(`SELECT * FROM burn WHERE nft_id=${tokenId}`);
    assert.strictEqual(rows.length, 1);
    const wbPubKey = Buffer.from(body.wbpubkey.slice(2), 'hex');
    const secret = ecdh.computeSecret(wbPubKey);
    const iv = Buffer.from(body.iv.slice(2), 'hex');
    const hashOrigF = await hashfile(
      `${config.asset.folder}/private/2/main.png`,
    );
    const fileName = path.join(
      config.asset.folder,
      'exclusive',
      editionId.toString(),
      newRank.toString(),
      `0x${pubKey}`,
      'main.png',
    );
    const input = fs.createReadStream(fileName);
    const tmpFile = path.join(config.asset.folder, 'tmp');
    const output = fs.createWriteStream(tmpFile);
    const decipher = crypto.createDecipheriv('aes-256-cbc', secret, iv);
    await pipeline(input, decipher, output);
    const hashAfterDec = await hashfile(tmpFile);
    assert.strictEqual(hashAfterDec, hashOrigF);
    await fs.promises.unlink(tmpFile);
  }).timeout(5000);
});

describe('Create a collector and check avatar', () => {
  it('create a collector for domain 2', async () => {
    const account = await web3.eth.accounts.create();
    let res = await fetch(`${testConfig.server}/login`, {
      headers: { Host: 'perrotin.com' },
    });
    const authenticateHdr = res.headers.get('www-authenticate');
    const bearerStart = 'Bearer realm="wbr", challenge="';
    const challenge = authenticateHdr.slice(bearerStart.length, -1);
    const signed = await account.sign(challenge);
    const authHeader = `Bearer wbr.${challenge}.${signed.signature}`;
    res = await fetch(`${testConfig.server}/collector`, {
      method: 'post',
      body: JSON.stringify({
        name: account.address,
        rawdescription: '{ fr: "description" }',
        email: `${account.address}@perrotin.com`,
      }),
      headers: {
        Authorization: authHeader,
        Host: 'perrotin.com',
        'Content-Type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 200);
    const coll = await res.json();
    assert.strictEqual(coll.dns, 'perrotin.com');
    await hashfile(
      `${config.asset.folder}/img/collector/${coll.id}.jpg`,
    );
    // Color changes based on address => cannot really check hash...
  });
});

describe('pending owners from different contracts', () => {
  it('creates 2 collectors (one per domain)', async () => {
    const account = await web3.eth.accounts.create();
    const work1 = await artworkSvc.createArtwork({
      name: 'test work',
      rawdescription: { en: 'pending owners from diff contracts' },
      timestamp: new Date('2022-01-01').getTime() / 1000,
      contractid: 1,
    });
    const edition1 = await editionSvc.createEdition({
      artworkId: work1,
      description: { en: 'any description will do' },
    });
    const { newRank: rank1 } = await createBurnForAccount(
      account.address,
      edition1,
    );
    const {
      editionId: edition2,
      ranks: [rank2],
      nftIds: [nft2],
    } = await createBurnToReveal(1, { contractid: 2 });
    const [contractOwner] = await web3.eth.getAccounts();
    const contractMethods = web3.PNFT[2].methods;
    const mintInvocation = contractMethods.mint(0, web3.utils.toNumber(nft2));
    let gasEstimate = await mintInvocation.estimateGas({ from: contractOwner });
    await mintInvocation.send({
      from: contractOwner,
      gas: gasEstimate,
    });
    const xferInvocation = contractMethods.safeTransferFrom(
      contractOwner,
      account.address,
      nft2,
    );
    gasEstimate = await xferInvocation.estimateGas({ from: contractOwner });
    await xferInvocation.send({
      from: contractOwner,
      gas: gasEstimate,
    });
    let rows = { length: 0 };
    while (rows.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      [rows] = await sql.query(
        `SELECT owner_eth_addr FROM pending_burn
         WHERE nft_id=${nft2} AND contract_id=2
         AND owner_eth_addr=${account.address}`,
      );
    }
    await burnSvc.revealBurn(2, nft2, edition2, rank2);
    [rows] = await sql.query(
      `SELECT edition_id, rank FROM pending_owner
       WHERE eth_addr=${account.address}
       ORDER BY edition_id`,
    );
    assert.strictEqual(rows.length, 2);
    assert.strictEqual(rows[0].edition_id.toString(), edition1);
    assert.strictEqual(rows[0].rank, rank1);
    assert.strictEqual(rows[1].edition_id.toString(), edition2);
    assert.strictEqual(rows[1].rank, rank2);
    // Let's create collectors...
    const { id: coll1 } = await collectorSvc.createCollector({
      name: `Mr ${account.address}`,
      description: { en: 'No bio!' },
      ethAddr: account.address,
      email: `${account.address}@wallburners.art`,
      dns: 'wallburners.art',
    });
    const { id: coll2 } = await collectorSvc.createCollector({
      name: `Mr ${account.address}`,
      description: { en: 'No bio!' },
      ethAddr: account.address,
      email: `${account.address}@perrotin.com`,
      dns: 'perrotin.com',
    });
    [rows] = await sql.query(
      `SELECT edition_id, rank FROM pending_owner
       WHERE eth_addr=${account.address}
       ORDER BY edition_id`,
    );
    assert.strictEqual(rows.length, 0);
    [rows] = await sql.query(
      `SELECT * FROM burn
       WHERE edition_id in (?, ?)
       ORDER BY edition_id`,
      [edition1, edition2],
    );
    assert.strictEqual(rows.length, 2);
    assert.strictEqual(rows[0].owner_id, coll1);
    assert.strictEqual(rows[1].owner_id, coll2);
  }).timeout(3000);
});
