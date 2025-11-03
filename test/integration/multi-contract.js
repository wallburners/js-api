import assert from 'assert';
import fetch from 'node-fetch';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { pipeline } from 'stream/promises';

import sql from '../../utils/db.js';
import { PNFTContract } from '../../utils/ethers.js';

import config from '../../config.js';

import editionSvc from '../../services/EditionService.js';
import burnSvc from '../../services/BurnService.js';
import artworkSvc from '../../services/ArtworkService.js';
import assetSvc from '../../services/AssetService.js';
import collectorSvc from '../../services/CollectorService.js';
import revealSvc from '../../services/RevealService.js';
import contractSvc from '../../services/ContractService.js';

import ensureWalletCollector from '../helpers/setupAccount.js';
import { login, newLoggedInPwdAccount } from '../helpers/login.js';
import hashfile from '../helpers/hashfile.js';
import createBurnForAccount from '../helpers/createBurnForAccount.js';
import createBurnToReveal from '../helpers/createBurnToReveal.js';
import createBurn from '../helpers/createBurn.js';

import testConfig from '../config.js';

const CURVE = 'prime256v1';

describe('Purchase a personal NFT and transfer it', () => {
  it('put a burn on sale and buy it without minting', async () => {
    const contractId = 2;
    const contractInfo = await contractSvc.getContractById(contractId);
    const userContract = await contractInfo.smartContract();
    const [,,,,, buyer] = await userContract.getSigners();
    await ensureWalletCollector(await buyer.getAddress(), 'perrotin.com');
    const artworkId = await artworkSvc.createArtwork({
      name: 'Artwork for second smart contract',
      rawdescription: { en: 'Work for the other smart contract' },
      timestamp: new Date('2022-01-01').getTime() / 1000,
      contractid: contractId,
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
      undefined,
      undefined,
      undefined,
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
    const contract = await PNFTContract.create(
      'http://localhost:8545',
      contractaddr,
    );
    const buyTx = await contract.connect(buyer).buyAtPrice(...params, {
      value: 2000000000000,
    });
    await buyTx.wait();
    const newOwner = await contract.ownerOf(tokenId);
    const buyerAddr = await buyer.getAddress();
    assert.strictEqual(newOwner, buyerAddr);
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
    assert.strictEqual(dbOwner, buyerAddr.toLowerCase());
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
    const signed = await contract.signWithEOA(nonce, newOwner);
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const appSecret = Buffer.from(config.app.secret_b64, 'base64');
    const appIV = crypto.randomBytes(16);
    const now = Math.round(Date.now() / 1000).toString();
    const cipher = crypto.createCipheriv('aes-256-cbc', appSecret, appIV);
    const appToken = Buffer.concat(
      [appIV, cipher.update(now), cipher.final()],
    ).toString('base64');
    res = await fetch(`${testConfig.server}/burnhost`, {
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
    const contractInfo = await contractSvc.getContractByDns('perrotin.com');
    const userContract = await contractInfo.smartContract();
    const account = await userContract.createSigner();
    let res = await fetch(`${testConfig.server}/login`, {
      headers: { Host: 'perrotin.com' },
    });
    const authenticateHdr = res.headers.get('www-authenticate');
    const bearerStart = 'Bearer realm="wbr", challenge="';
    const challenge = authenticateHdr.slice(bearerStart.length, -1);
    const signed = await userContract.signWithEOA(challenge, account);
    const authHeader = `Bearer wbr.${challenge}.${signed}`;
    const accountAddr = await account.getAddress();
    res = await fetch(`${testConfig.server}/collector`, {
      method: 'post',
      body: JSON.stringify({
        name: accountAddr,
        rawdescription: '{ fr: "description" }',
        email: `${accountAddr}@perrotin.com`,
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
    //  This works because the two contracts are on the same chain
    // and accounts work there.
    const contractInfo = await contractSvc.getContractByDns('wallburners.art');
    const userContract = await contractInfo.smartContract();
    const account = await userContract.createSigner();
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
      workId: work2,
      editionId: edition2,
      ranks: [rank2],
    } = await createBurnToReveal(1, { contractid: 2 }, account.address);
    await revealSvc.revealArtwork(work2);
    let [rows] = await sql.query(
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

describe('Purchase in fiat with different square', () => {
  it('buy from papier3 square', async () => {
    const cId = 6;
    const [[{ locId, appId, dns }]] = await sql.query(
      `SELECT location_id locId, application_id appId, dns
       FROM contract WHERE id=?`,
      [cId],
    );
    const { editionId, ranks: [rank] } = await createBurn(
      1,
      { contractid: cId },
    );
    const { id, authHeader } = await newLoggedInPwdAccount(dns);
    // .01 POL
    await burnSvc.onSale(editionId, 1, '10000000000000000', null, null);
    let res = await fetch(
      `${testConfig.server}/purchase/square/token/${editionId}/${rank}`,
      { headers: { Authorization: authHeader, Host: dns } },
    );
    assert.strictEqual(res.status, 200);
    const {
      locationid,
      applicationid,
      eurocentprice,
      pricetag,
      pricetageuro,
      purchasetoken,
    } = await res.json();
    assert.strictEqual(locationid, locId);
    assert.strictEqual(applicationid, appId);
    assert.ok(purchasetoken.length > 40);
    assert.match(pricetag, /^0\.01 POL$/);
    assert.match(pricetageuro, /^[0-9]{1,2}(\.[0-9]{1,2}|) €$/);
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
    const [[{ owner_id: ownerId, nft_id: nftId }]] = await sql.query(
      'SELECT owner_id, nft_id FROM burn WHERE edition_id=? AND rank=?',
      [editionId, rank],
    );
    assert.strictEqual(ownerId, id);
    assert.strictEqual(nftId, null);
    const [[{
      eur_cent_price: dbEuroCentPrice,
      invoice_id: invoiceId,
    }]] = await sql.query(
      `SELECT eur_cent_price, invoice_id
       FROM burn_purchase WHERE edition_id=? AND rank=?`,
      [editionId, rank],
    );
    assert.strictEqual(dbEuroCentPrice, eurocentprice);
    assert.strictEqual(invoiceId, null);
  }).timeout(4000);
});
