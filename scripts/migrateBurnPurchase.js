import fs from 'fs';

import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import { scriptEnd } from '../utils/script.js';
import stringifyWithBI from '../utils/stringify.js';

import buySvc from '../services/BuyService.js';
import contractSvc from '../services/ContractService.js';
import Burn from '../models/Burn.js';

/**
 * Migration 2.15.0.1 => 2.15.0.2 (burn purchases for all mints)
 */
async function getMintInfos() {
  const result = {};
  const contracts = await contractSvc.getAllContracts();
  for (let i = 0; i < contracts.length; i++) {
    // eslint-disable-next-line no-await-in-loop
    const contract = await (contracts[i].smartContract());
    // eslint-disable-next-line no-await-in-loop
    const events = await contract.getPastEvents(
      'Transfer',
      { fromBlock: 'earliest', toBlock: 'latest' },
    );
    let previousEditionId;
    let previousRank;
    for (let j = 0; j < events.length; j++) {
      const {
        transactionHash,
        returnValues: { from, to, tokenId },
      } = events[j];
      const nftId = Burn.toBurnId(tokenId);
      const { editionId, rank } = Burn.fromBurnId(nftId);
      // eslint-disable-next-line no-await-in-loop
      const txReceipt = await contract.getTransaction(transactionHash);
      const { value } = txReceipt;
      if (editionId !== previousEditionId || rank !== previousRank) {
        if (result[editionId] === undefined) {
          result[editionId] = {};
        }
        result[editionId][rank] = { trx: [], nftId, contractId: i };
        previousEditionId = editionId;
        previousRank = rank;
      }
      if (result[editionId][rank] === undefined) {
        result[editionId][rank] = { trx: [], nftId, contractId: i };
      }
      result[editionId][rank].trx.push({
        transactionHash,
        from,
        to,
        value,
      });
    }
    logger.info(`Got all data for contract ${i}`);
  }
  Object.keys(result).forEach((edId) => {
    Object.keys(result[edId]).forEach((rank) => {
      const r = result[edId][rank];
      r.from = r.trx[0].from;
      const lastTrx = r.trx[r.trx.length - 1];
      r.to = lastTrx.to;
      for (let i = 0; i < r.trx.length - 1; i++) {
        if (r.trx[i].to !== r.trx[i + 1].from) {
          throw new Error(`transfer gap: ${edId}/${rank} - ${r.trx[i].transactionHash}`);
        }
      }
      r.value = r.trx.reduce((s, t) => s + BigInt(t.value), BigInt(0));
      r.txHash = lastTrx.transactionHash;
      result[r.nftId] = r;
    });
  });
  return result;
}

async function recordBPFromBlockchain(
  editionId,
  rank,
  nftId,
  ownerAddr,
  onChainData,
) {
  if (onChainData[nftId]) {
    const {
      txHash,
      contractId,
      to,
      value,
      trx,
    } = onChainData[nftId];
    if (trx.length === 2 && to.toLowerCase() === ownerAddr && value === 0n) {
      logger.info(`${editionId}/${rank} was airdropped.`);
    } else if (trx.length === 1 && to.toLowerCase() === ownerAddr && value === 0n) {
      const tokenId = Burn.toBurnId(nftId);
      fs.appendFileSync('rbp.inst', `recordETHPurchase ${txHash} ${contractId} ${tokenId} null ${to} ${value}\n`);
      logger.debug('Recording ETH purchase at 0');
    } else {
      logger.info(`Not sure what ${editionId}/${rank} ${ownerAddr} is: ${stringifyWithBI(onChainData[nftId])}`);
    }
  } else {
    logger.error(`No chain data about ${editionId}/${rank}=${nftId}`);
  }
}

async function recordBPFromThinAir(editionId, rank, ownerId) {
  const paymentId = `freemint${ownerId}-${editionId}-${rank}-0-${new Date().toISOString().substring(0, 10)}`;
  fs.appendFileSync('rbp.inst', `recordEURPurchase ${paymentId} ${editionId} ${rank} null ${ownerId} 0\n`);
  logger.debug('Recording EUR purchase at 0');
}

async function execRecordFile() {
  const data = fs.readFileSync('rbp.inst', { encoding: 'utf-8' });
  const lines = data.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const [type, ...args] = lines[i].split(' ');
    if (type === 'recordETHPurchase') {
      const [txHash, contractId, nftId, seller, buyerAddr, value] = args;
      const sellerAddr = seller === 'null' ? null : seller;
      // eslint-disable-next-line no-await-in-loop
      await buySvc.recordETHPurchase(
        txHash,
        contractId,
        nftId,
        sellerAddr,
        buyerAddr,
        value,
      );
    } else if (type === 'recordEURPurchase') {
      const [paymentId, editionId, rank, seller, buyerId, value] = args;
      const sellerId = seller === 'null' ? null : seller;
      // eslint-disable-next-line no-await-in-loop
      await buySvc.recordEURPurchase(
        paymentId,
        editionId,
        rank,
        sellerId,
        buyerId,
        value,
      );
    }
  }
}

(async (args) => {
  if (args[2] === 'exec') {
    logger.debug('Executing instructions from rbp.inst');
    await execRecordFile();
  } else {
    fs.rmSync('rbp.inst', { force: true });
    // eslint-disable-next-line no-extend-native
    BigInt.prototype.toJSON = function tS() { return this.toString(); };
    const [rows] = await sql.query(
      `SELECT edition_id, rank, owner_id, nft_id, collector.eth_addr,
              artwork.contract_id,
              ( SELECT COUNT(*) FROM burn_purchase
                WHERE burn_purchase.edition_id=burn.edition_id
                AND burn_purchase.rank = burn.rank ) bpCount
       FROM burn, edition, artwork, collector
       WHERE owner_id=collector.id
       AND burn.edition_id=edition.id
       AND edition.artwork_id=artwork.id
       AND NOT EXISTS (SELECT * FROM burn_purchase bp
                       WHERE burn.edition_id=bp.edition_id
                       AND burn.rank=bp.rank
                       AND bp.seller_id IS NULL)`,
    );
    const onChainData = await getMintInfos();
    for (let i = 0; i < rows.length; i++) {
      const {
        edition_id: editionId,
        rank,
        nft_id: nft,
        bpCount,
        eth_addr: ethAddr,
        contract_id: contractId,
        owner_id: ownerId,
      } = rows[i];
      const nftId = nft ? `0x${nft.toString('hex')}` : null;
      logger.debug(`Processing ${editionId}/${rank}=${nftId} (${bpCount} bp)`);
      if (nftId) {
        // eslint-disable-next-line no-await-in-loop
        await recordBPFromBlockchain(
          editionId,
          rank,
          nftId,
          `0x${ethAddr.toString('hex')}`,
          onChainData,
        );
      } else if (onChainData[editionId] && onChainData[editionId][rank]) {
        logger.error(`Chain data but burn.nft_id=null ${editionId}/${rank}`);
      } else {
        // eslint-disable-next-line no-await-in-loop
        await recordBPFromThinAir(
          editionId,
          rank,
          ownerId,
          contractId,
        );
      }
    }
  }
  scriptEnd();
})(process.argv);
