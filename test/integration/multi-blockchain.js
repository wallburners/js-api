import assert from 'assert';
import fetch from 'node-fetch';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { pipeline } from 'stream/promises';

import sql from '../../utils/db.js';
import { PNFTContract } from '../../utils/ethers.js';

import config from '../../config.js';

import contractSvc from '../../services/ContractService.js';
import editionSvc from '../../services/EditionService.js';
import burnSvc from '../../services/BurnService.js';
import artworkSvc from '../../services/ArtworkService.js';
import assetSvc from '../../services/AssetService.js';

import ensureWalletCollector from '../helpers/setupAccount.js';
import createBurn from '../helpers/createBurn.js';
import { login } from '../helpers/login.js';
import hashfile from '../helpers/hashfile.js';

import testConfig from '../config.js';

const CURVE = 'prime256v1';

describe('Blockchain info varies with domain', () => {
  it('Gets info from wallburners', async () => {
    const response = await fetch(
      `${testConfig.server}/chain`,
      { headers: { Host: 'dev.wallburners.art' } },
    );
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body.chainid, '31337');
    assert.strictEqual(body.symbol, 'ETH');
  });

  it('Gets info from wallburners', async () => {
    const response = await fetch(
      `${testConfig.server}/chain`,
      { headers: { Host: 'dev.papier3.be' } },
    );
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body.chainid, '31338');
    assert.strictEqual(body.symbol, 'POL');
  });
});

describe('Price tags', () => {
  it('price tags appear in the currency of the blockchain', async () => {
    const contractInfo = await contractSvc.getContractByDns('dev.papier3.be');
    const contractid = contractInfo.id;
    const { editionId, ranks: [rank] } = await createBurn(1, { contractid });
    await burnSvc.onSale(editionId, rank, '20000000000000000000', null, null);
    const response = await fetch(
      `${testConfig.server}/edition/${editionId}`,
    );
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.strictEqual(body.editions[0].pricetag, '20 POL');
    assert.strictEqual(body.pricetag, '20 POL');
  });
});

describe('Purchase a NFT book on Polygon and transfer it', () => {
  it('put a burn on sale and buy it without minting', async () => {
    const contractInfo = await contractSvc.getContractByDns('dev.papier3.be');
    const nftBookContract = await contractInfo.smartContract();
    const [,,,,, buyer] = await nftBookContract.getSigners();
    const buyerAddr = await buyer.getAddress();
    await ensureWalletCollector(buyerAddr, 'dev.papier3.be');
    const artworkId = await artworkSvc.createArtwork({
      name: 'Moby Dick',
      rawdescription: { en: 'The famous book about whales' },
      timestamp: new Date('1851-01-01').getTime() / 1000,
      contractid: contractInfo.id,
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
    await assetSvc.setAsset(
      editionId,
      'moby-dick',
      fs.createReadStream(path.join(
        config.asset.folder,
        'moby-dick.epub',
      )),
      fs.createReadStream(path.join(
        config.asset.folder,
        'private',
        '2',
        'main.png',
      )),
    );
    await sql.query(
      'UPDATE burn SET wei_price=2000000000000 WHERE edition_id=? AND rank=?',
      [editionId, newRank],
    );
    const { authHeader } = await login(buyer, 'dev.papier3.be');
    let res = await fetch(
      `${testConfig.server}/burn/${editionId}/${newRank}/purchasetoken`,
      { headers: { Authorization: authHeader, Host: 'dev.papier3.be' } },
    );
    assert.strictEqual(res.status, 200);
    const { contractaddr, params } = await res.json();
    const tokenId = params[0];
    const contract = await PNFTContract.create(
      'http://localhost:8546',
      contractaddr,
    );
    const buyTx = await contract.connect(buyer).buyAtPrice(...params, {
      value: 2000000000000,
    });
    await buyTx.wait();
    const newOwner = await contract.ownerOf(tokenId);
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
        headers: { Authorization: authHeader, Host: 'dev.papier3.be' },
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
    assert.strictEqual(body.exclusivecontents.length, 2);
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
    assert.strictEqual(body.exclusivecontents.length, 2);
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
