import BN from 'bn.js';

import config from '../config.js';
import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';
import cipher from '../utils/cipher.js';

import NotFoundError from '../utils/NotFoundError.js';
import TechnicalError from '../utils/TechnicalError.js';

import Burn from '../models/Burn.js';
import { priceTag, priceTagEuro } from '../models/Artwork.js';

import assetSvc from './AssetService.js';
import burnSvc from './BurnService.js';
import whitelistSvc from './WhitelistService.js';
import contractSvc from './ContractService.js';
import collectorSvc from './CollectorService.js';
import idSvc from './IDService.js';
import fiatPriceSvc from './FiatPriceService.js';

class NotForSaleError extends Error {}
class InvalidTokenError extends Error {}
class AlreadyMintedError extends Error {}
class NotOwnerError extends Error {}
class NoWalletError extends Error {}

async function signPriceWithAccount(
  domainName,
  contractAddr,
  tokenId,
  price,
  owner,
  buyer,
  deadline,
  cutAmount,
  cutAccount,
) {
  logger.debug(
    `SP(${domainName},${contractAddr},${tokenId},${price},${owner},${buyer},${deadline},${cutAmount},${cutAccount})`,
  );
  const chainId = await web3.eth.getChainId();
  const hashedName = web3.utils.soliditySha3(domainName);
  const hashedVersion = web3.utils.soliditySha3({ t: 'string', v: '1' });
  let typeHash = web3.utils.soliditySha3(
    'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)',
  );
  const domainHash = web3.utils.soliditySha3(
    { t: 'bytes32', v: typeHash },
    { t: 'bytes32', v: hashedName },
    { t: 'bytes32', v: hashedVersion },
    { t: 'uint256', v: chainId },
    { t: 'bytes32', v: web3.utils.padLeft(contractAddr, 64) },
  );
  typeHash = web3.utils.soliditySha3('SP(uint256 tokenId,uint256 price,address owner,address buyer,uint256 deadline,uint256 cutAmount,address cutAccount)');
  const structHash = web3.utils.soliditySha3(
    { t: 'bytes32', v: typeHash },
    { t: 'uint256', v: tokenId },
    { t: 'uint256', v: price },
    { t: 'bytes32', v: web3.utils.padLeft(owner, 64) },
    { t: 'bytes32', v: web3.utils.padLeft(buyer, 64) },
    { t: 'uint256', v: deadline },
    { t: 'uint256', v: cutAmount },
    { t: 'bytes32', v: web3.utils.padLeft(cutAccount, 64) },
  );
  const hashTypedDataV4 = web3.utils.soliditySha3(
    { t: 'bytes', v: '0x1901' },
    { t: 'bytes32', v: domainHash },
    { t: 'bytes32', v: structHash },
  );
  const { signature } = await web3.eth.accounts.sign(
    hashTypedDataV4,
    config.eth.burn_op_private_key_hex,
  );
  const v = signature.slice(128 + 2, 130 + 2);
  let openZeppelinSig = signature;
  if (v === '00') {
    openZeppelinSig = `${signature.slice(0, 128 + 2)}1b`;
  } else if (v === '01') {
    openZeppelinSig = `${signature.slice(0, 128 + 2)}1c`;
  }
  logger.debug(`SP <- ${openZeppelinSig}`);
  return openZeppelinSig;
}

async function burnSaleInfo(editionId, rank, buyerId) {
  const wlP = whitelistSvc.getWhitelistEdition(editionId, buyerId);
  const [rows] = await sql.query(`SELECT nft_id, wei_price, drop_date,
      artwork_id, artwork.contract_id, contract.name contract_name,
      contract_addr, secondary_sales_addr, owner_id,
      pending_owner.eth_addr pending_owner_addr,
      ( SELECT COUNT(*) FROM burn_purchase
        WHERE burn_purchase.edition_id=burn.edition_id
        AND burn_purchase.rank=burn.rank ) previous_sales
      FROM edition, artwork, contract, burn
      LEFT JOIN pending_owner
      ON pending_owner.edition_id=burn.edition_id
      AND pending_owner.rank=burn.rank
      WHERE burn.edition_id=? AND burn.rank = ?
      AND edition.id=burn.edition_id
      AND artwork.id=edition.artwork_id
      AND artwork.contract_id=contract.id`, [editionId, rank]);
  const whitelistArray = await wlP;
  if (rows.length === 0) {
    throw new NotFoundError(`No burn for ${editionId}/${rank}`);
  }
  const dropDate = rows[0].drop_date;
  let price = rows[0].wei_price;
  logger.debug(`Found ${whitelistArray.length} whitelists`);
  const now = Date.now();
  let whitelistId = null;
  // Whitelists do not apply to secondary sales.
  if (
    whitelistArray.length !== 0 && rows[0].owner_id === null
    && rows[0].pending_owner_addr === null
  ) {
    //  Get cheapest price from whitelists.
    whitelistArray.forEach((wl) => {
      if (price === null || price > wl.price) {
        price = wl.price;
        whitelistId = wl.whitelistid;
      }
    });
    logger.info(`Using price ${price} from whitelist ${whitelistId}`);
  } else if (price === null || (dropDate && dropDate.getTime() > now)) {
    throw new NotForSaleError(`Burn ${editionId}/${rank} is not for sale.`);
  }
  const tokenId = Burn.toBurnId(editionId, rank);
  const contractId = rows[0].contract_id;
  let owner;
  const nftMinted = rows[0].nft_id !== null;
  if (nftMinted) {
    owner = await web3.PNFT[contractId].methods.ownerOf(tokenId).call();
  } else {
    logger.info(`Selling non-minted burn : ${editionId}/${rank}`);
    // Anything but a valid address will fail here, so use the contract one.
    owner = web3.PNFT[contractId].options.address;
  }
  const deadline = now + 120 * 1000;
  let royalty = '0';
  if (rows[0].previous_sales > 0) {
    // 5%
    royalty = web3.utils.toBN(price).divn(20).toString();
  }
  return {
    tokenId,
    weiPrice: price,
    whitelistId,
    contractAddr: rows[0].contract_addr.toString('hex'),
    secondarySales: `0x${rows[0].secondary_sales_addr.toString('hex')}`,
    contractName: rows[0].contract_name,
    owner,
    royalty,
    deadline,
    nftMinted,
    ownerId: rows[0].owner_id,
  };
}

async function purchaseToken(editionId, rank, buyerAddr, buyerId) {
  const saleInfo = await burnSaleInfo(editionId, rank, buyerId);
  let banP = null;
  const whitelisted = saleInfo.whitelistId > 0;
  if (whitelisted) {
    banP = whitelistSvc.banMember(
      saleInfo.whitelistId,
      buyerId,
      new Date(saleInfo.deadline + 300 * 1000),
    );
  }
  const signature = await signPriceWithAccount(
    saleInfo.contractName,
    saleInfo.contractAddr,
    saleInfo.tokenId,
    saleInfo.weiPrice,
    saleInfo.owner,
    buyerAddr,
    saleInfo.deadline,
    saleInfo.royalty,
    saleInfo.secondarySales,
  );
  await banP; // OK even if bamP is null
  return {
    contractaddr: `0x${saleInfo.contractAddr}`,
    price: saleInfo.weiPrice,
    pricetag: priceTag(saleInfo.weiPrice),
    whitelisted,
    params: [
      saleInfo.tokenId,
      saleInfo.weiPrice,
      saleInfo.owner,
      saleInfo.deadline,
      saleInfo.royalty,
      saleInfo.secondarySales,
      signature,
    ],
  };
}

async function mintOwned(editionId, rank, collectorId) {
  const [collInfo, [rows]] = await Promise.all([
    collectorSvc.getCollectorById(collectorId),
    sql.query(`SELECT nft_id, contract.name contract_name,
           artwork.contract_id, secondary_sales_addr, contract_addr, owner_id
      FROM burn, edition, artwork, contract
      WHERE edition_id=? AND rank = ?
      AND edition.id=burn.edition_id
      AND artwork.id=edition.artwork_id
      AND artwork.contract_id=contract.id`, [editionId, rank]),
  ]);
  if (rows.length === 0) {
    throw new NotFoundError(`No burn for ${editionId}/${rank}`);
  }
  if (rows[0].nft_id) {
    throw new AlreadyMintedError(
      `${editionId}/${rank} already minted: ${rows[0].nft_id}`,
    );
  }
  if (rows[0].owner_id !== collectorId) {
    throw new NotOwnerError(
      `${editionId}/${rank} owned by ${rows[0].owner_id}, not ${collectorId}`,
    );
  }
  if (!collInfo.ethAddr) {
    throw new NoWalletError(`No ETH address for ${collectorId}`);
  }
  // Always free for owner
  const price = 0;
  const buyer = collInfo.ethAddr;
  const now = Date.now();
  const tokenId = Burn.toBurnId(editionId, rank);
  const contractId = rows[0].contract_id;
  // Anything but a valid address will fail here, so use the contract one.
  const owner = web3.PNFT[contractId].options.address;
  const deadline = now + 120 * 1000;
  const royalty = '0';
  const contractAddr = rows[0].contract_addr.toString('hex');
  const secondarySales = `0x${rows[0].secondary_sales_addr.toString('hex')}`;
  const signature = await signPriceWithAccount(
    rows[0].contract_name,
    contractAddr,
    tokenId,
    price,
    owner,
    buyer,
    deadline,
    royalty,
    secondarySales,
  );
  return {
    contractaddr: `0x${contractAddr}`,
    price,
    pricetag: priceTag(price),
    params: [
      tokenId,
      price,
      owner,
      deadline,
      royalty,
      secondarySales,
      signature,
    ],
  };
}

const PAYMENT_SECRET = Buffer.from(config.payment.secret_b64, 'base64');

async function fiatPurchaseToken(editionId, rank, buyerId) {
  const saleInfo = await burnSaleInfo(editionId, rank, buyerId);
  let banP = null;
  const whitelisted = saleInfo.whitelistId > 0;
  if (whitelisted) {
    banP = whitelistSvc.banMember(
      saleInfo.whitelistId,
      buyerId,
      new Date(saleInfo.deadline + 300 * 1000),
    );
  }
  if (saleInfo.nftMinted) {
    throw new NotForSaleError(
      `${editionId}/${rank} not for sale in fiat: it exists on the blockchain`,
    );
  }
  const eurocentprice = await fiatPriceSvc.getEuroCentPrice(saleInfo.weiPrice);
  const toSign = [Date.now(), eurocentprice, saleInfo.weiPrice,
    saleInfo.ownerId, buyerId, 'B', editionId, rank].join('-');
  await banP;
  return {
    eurocentprice,
    pricetag: `${priceTag(saleInfo.weiPrice)}`,
    pricetageuro: `${priceTagEuro(eurocentprice)}`,
    whitelisted,
    purchasetoken: cipher.crypt(toSign, PAYMENT_SECRET),
  };
}

async function unrevealedSaleInfo(workId, buyerId) {
  const wlP = whitelistSvc.getWhitelist(workId, buyerId);
  //  Sales can be in progress for 4 minutes max (that's 2x the deadline of
  // the purchase token): pending burns are locked from sale for this period.
  const [rows] = await sql.query(`SELECT nft_id, prereveal_wei_price,
      reveal_date, drop_date, sale_in_progress_since, artwork_rank,
      artwork_id, artwork.contract_id, contract.name contract_name,
      contract_addr, secondary_sales_addr, owner_eth_addr, owner_id
      FROM pending_burn, artwork, contract
      WHERE artwork_id=?
      AND artwork.id=pending_burn.artwork_id
      AND artwork.contract_id=contract.id`, [workId]);
  const whitelistArray = await wlP;
  if (rows.length === 0) {
    throw new NotFoundError(`No pending burn on sale for ${workId}`);
  }
  const now = Date.now();
  const candidates = rows.filter(
    (r) => (
      r.owner_eth_addr === null
      && r.owner_id === null
      && (
        r.sale_in_progress_since === null
        || now - r.sale_in_progress_since > 240 * 1000
      )
    ),
  );
  if (candidates.length === 0) {
    throw new NotForSaleError(`No unrevealed burn ${workId} avail. for sale.`);
  }
  logger.info(`${candidates.length} pending burns on sale for work ${workId}`);
  const [onSale] = candidates;
  if (onSale.reveal_date === null || onSale.reveal_date < now) {
    throw new NotForSaleError(`Reveal date for burn ${workId} passed.`);
  }
  const dropDate = onSale.drop_date;
  let price = onSale.prereveal_wei_price;
  let wlId;
  if (whitelistArray.length !== 0) {
    //  Get cheapest price from whitelists.
    whitelistArray.forEach((wl) => {
      if (price > wl.price) {
        price = wl.price;
        wlId = wl.whitelistid;
      }
    });
    logger.info(`Using price ${price} from whitelist ${wlId}`);
  } else if (price === null || (dropDate && dropDate.getTime() > now)) {
    throw new NotForSaleError(`Unrevealed burn ${workId} is not for sale.`);
  }
  const nftId = `0x${onSale.nft_id.toString('hex')}`;
  const contractId = onSale.contract_id;
  // Anything but a valid address will fail here, so use the contract one.
  const contractAddr = onSale.contract_addr.toString('hex');
  const owner = `0x${contractAddr}`;
  const deadline = now + 120 * 1000;
  const banTasks = [];
  const whitelisted = wlId !== undefined;
  if (whitelisted) {
    banTasks.push(whitelistSvc.banMember(
      wlId,
      buyerId,
      new Date(deadline + 300 * 1000),
    ));
  }
  banTasks.push(sql.query(
    `UPDATE pending_burn SET sale_in_progress_since=CURRENT_TIMESTAMP()
     WHERE nft_id=${nftId} AND contract_id=?`,
    [contractId],
  ));
  await Promise.all(banTasks);
  // It is always a first sale (comes from pending_burn), so no royalty.
  // But account MUST be a valid address.
  return {
    royalty: '0',
    secondarySales: `0x${onSale.secondary_sales_addr.toString('hex')}`,
    contractName: onSale.contract_name,
    contractAddr,
    nftId,
    weiPrice: price,
    owner,
    deadline,
    contractId,
    workRank: onSale.artwork_rank,
    ownerId: onSale.owner_id,
    whitelisted,
  };
}

async function unrevealedPurchaseToken(workId, buyerAddr, buyerId) {
  const saleInfo = await unrevealedSaleInfo(workId, buyerId);
  const signature = await signPriceWithAccount(
    saleInfo.contractName,
    saleInfo.contractAddr,
    saleInfo.nftId,
    saleInfo.weiPrice,
    saleInfo.owner,
    buyerAddr,
    saleInfo.deadline,
    saleInfo.royalty,
    saleInfo.secondarySales,
  );
  return {
    contractaddr: `0x${saleInfo.contractAddr}`,
    price: saleInfo.weiPrice,
    pricetag: priceTag(saleInfo.weiPrice),
    whitelisted: saleInfo.whitelisted,
    params: [
      saleInfo.nftId,
      saleInfo.weiPrice,
      saleInfo.owner,
      saleInfo.deadline,
      saleInfo.royalty,
      saleInfo.secondarySales,
      signature,
    ],
  };
}

async function unrevealedFiatPurchaseToken(workId, buyerId) {
  const saleInfo = await unrevealedSaleInfo(workId, buyerId);
  const eurocentprice = await fiatPriceSvc.getEuroCentPrice(saleInfo.weiPrice);
  const toSign = [Date.now(), eurocentprice, saleInfo.weiPrice,
    saleInfo.ownerId, buyerId, 'U', workId, saleInfo.workRank,
    saleInfo.contractId, saleInfo.nftId].join('-');
  return {
    eurocentprice,
    pricetag: `${priceTag(saleInfo.weiPrice)}`,
    pricetageuro: `${priceTagEuro(eurocentprice)}`,
    whitelisted: saleInfo.whitelisted,
    purchasetoken: cipher.crypt(toSign, PAYMENT_SECRET),
  };
}

function validateFiatPurchaseToken(token, eurocentprice) {
  try {
    const [
      ts,
      originalPrice,
      weiPrice,
      sellerId,
      buyerId,
      type,
      ...ids
    ] = cipher.decrypt(token, PAYMENT_SECRET).split('-');
    const now = Date.now();
    if (ts > now) {
      throw new InvalidTokenError(`Purchase token in the future: ${ts}`);
    }
    if (now > ts + 300 * 1000) {
      throw new InvalidTokenError(`Purchase token too old: ${ts}`);
    }
    if (eurocentprice !== parseInt(originalPrice, 10)) {
      throw new InvalidTokenError(
        `Price changed: now ${eurocentprice} was ${originalPrice}`,
      );
    }
    if (type === 'B') {
      return {
        sellerId: sellerId === '' ? null : parseInt(sellerId, 10),
        editionId: ids[0],
        rank: parseInt(ids[1], 10),
        weiPrice,
      };
    }
    if (type !== 'U') {
      throw new InvalidTokenError(`Unknonw token type: ${type}`);
    }
    return {
      sellerId: sellerId === '' ? null : sellerId,
      buyerId: buyerId === '' ? null : buyerId,
      weiPrice,
      workId: parseInt(ids[0], 10),
      workRank: parseInt(ids[1], 10),
      contractId: parseInt(ids[2], 10),
      nftId: ids[3],
    };
  } catch (err) {
    logger.info(`Invalid fiat purchase token ${token}: ${err.stack}`);
    throw new InvalidTokenError(err.message);
  }
}

async function recordPurchase(
  paymentScope,
  txHash,
  contractId,
  tokenId,
  editionId,
  rank,
  sellerId,
  buyerId,
  price,
  currencyMultiplier,
  currency,
  eurCentPrice,
  invoiceId,
) {
  const query = `INSERT INTO burn_purchase
                   (payment_scope, transaction_hash, contract_id, nft_id,
                    edition_id, rank,
                    price, currency_multiplier, currency, eur_cent_price,
                    invoice_id, buyer_id, seller_id)
                 VALUES (?, ${txHash}, ?, ${tokenId ?? 'NULL'},
                         ?, ?,
                         ?, ?, ?, ?,
                         ?, ?, ?)`;
  logger.debug(`Recording purchase with ${query}`);
  const [res] = await sql.query(
    query,
    [paymentScope, contractId,
      editionId, rank,
      price, currencyMultiplier, currency, eurCentPrice,
      invoiceId, buyerId, sellerId],
  );
  sql.checkInsertNoDupResult(res, `record purchase ${txHash}`);
}

async function recordETHPurchase(
  txHash,
  contractId,
  tokenId,
  sellerAddr,
  buyerAddr,
  weiPrice,
) {
  const { dns, addr: cAddr } = await contractSvc.getContractById(contractId);
  const { id: buyerId } = await collectorSvc.getCollectorByWalletAndDomain(
    buyerAddr,
    dns,
  );
  const { id: sellerId } = sellerAddr === null ? { id: null }
    : await collectorSvc.getCollectorByWalletAndDomain(sellerAddr, dns);
  let editionId = null;
  let rank = null;
  let workId = null;
  try {
    const burnInfo = await burnSvc.getBurnInfoByContractAndNFT(
      cAddr,
      tokenId,
      null,
    );
    editionId = burnInfo.editions[0].id;
    rank = burnInfo.editions[0].burns[0].rank;
    workId = burnInfo.id;
  } catch (err) {
    if (!(err instanceof NotFoundError)) {
      throw err;
    }
    logger.debug(
      `No burn ${cAddr}/${tokenId} on ETH purchase. It is pending.`,
    );
    const [pB] = await sql.query(
      `SELECT artwork_id FROM pending_burn, contract
       WHERE pending_burn.nft_id=${tokenId}
       AND pending_burn.contract_id=contract.id
       AND contract.contract_addr=${cAddr}`,
    );
    workId = pB[0].artwork_id;
    logger.debug(
      `Burn ${cAddr}/${tokenId} is pending for w=${workId}.`,
    );
  }
  await recordPurchase(
    'ethereum',
    txHash,
    contractId,
    tokenId,
    editionId,
    rank,
    sellerId,
    buyerId,
    weiPrice,
    18,
    'ETH',
    null,
    null,
  );
  return {
    buyerId,
    workId,
    editionId,
    rank,
  };
}

async function recordEURPurchase(
  paymentId,
  editionId,
  rank,
  sellerId,
  buyerId,
  eurCentPrice,
) {
  const [
    { contractid: contractId, tokenid: tokenId },
    invoiceId,
  ] = await Promise.all([
    burnSvc.getContractAndNFT(editionId, rank),
    idSvc.getInvoiceId(),
  ]);
  const burnP = burnSvc.getBurnInfo(editionId, rank, null);
  const collectorP = collectorSvc.getCollectorById(buyerId);
  await recordPurchase(
    'square',
    `0x${Buffer.from(paymentId, 'ascii').toString('hex').padStart(64, '0')}`,
    contractId,
    tokenId,
    editionId,
    rank,
    sellerId,
    buyerId,
    eurCentPrice,
    2,
    'EUR',
    eurCentPrice,
    invoiceId,
  );
  const [burnInfo, collectorInfo] = await Promise.all([burnP, collectorP]);
  await assetSvc.generateInvoice(
    invoiceId,
    new Date(),
    Buffer.from(paymentId, 'ascii').toString('hex').padStart(64, '0'),
    burnInfo.name,
    burnInfo.editions[0].rarenesscode,
    burnInfo.editions[0].burns[0].rank,
    burnInfo.editions[0].total,
    eurCentPrice,
    'EUR',
    2,
    eurCentPrice,
    burnInfo.dns,
    collectorInfo.name,
  );
}

async function recordUnrevealedEURPurchase(
  paymentId,
  contractId,
  tokenId,
  sellerId,
  buyerId,
  eurCentPrice,
) {
  await recordPurchase(
    'square',
    `0x${Buffer.from(paymentId, 'ascii').toString('hex').padStart(64, '0')}`,
    contractId,
    tokenId,
    null,
    null,
    sellerId,
    buyerId,
    eurCentPrice,
    2,
    'EUR',
    eurCentPrice,
    null,
  );
  // Invoices to generate on reveal if purchase was in EUR (cannot do earlier).
}

async function setETHPurchaseEuroPrice(txHash, ethToEurRate) {
  const [rows] = await sql.query(
    `SELECT contract_addr, nft_id, price, currency, currency_multiplier,
            transaction_date, collector.name collector_name
     FROM burn_purchase, contract, collector
     WHERE contract_id=contract.id
     AND transaction_hash=${txHash}
     AND payment_scope='ethereum'
     AND collector.id=buyer_id`,
  );
  if (rows.length !== 1) {
    throw new NotFoundError(`No purchase for ethereum/${txHash}`);
  }
  const burnP = burnSvc.getBurnInfoByContractAndNFT(
    `0x${rows[0].contract_addr.toString('hex')}`,
    `0x${rows[0].nft_id.toString('hex')}`,
    null,
  );
  let eurCentPrice;
  if (ethToEurRate === undefined) {
    eurCentPrice = await fiatPriceSvc.getEuroCentPrice(
      rows[0].price,
      rows[0].transaction_date,
    );
  } else {
    eurCentPrice = new BN(rows[0].price).imuln(ethToEurRate)
      .divRound(new BN('10000000000000000')).toNumber();
  }
  const invoiceId = await idSvc.getInvoiceId();
  const [res] = await sql.query(
    `UPDATE burn_purchase SET eur_cent_price=?, invoice_id=?
     WHERE transaction_hash=${txHash} AND payment_scope='ethereum'`,
    [eurCentPrice, invoiceId],
  );
  sql.checkUpdateResult(
    res,
    `set EUR=${eurCentPrice}, inv=${invoiceId} for ethereum/${txHash}`,
  );
  const burnInfo = await burnP;
  await assetSvc.generateInvoice(
    invoiceId,
    rows[0].transaction_date,
    txHash.slice(2),
    burnInfo.name,
    burnInfo.editions[0].rarenesscode,
    burnInfo.editions[0].burns[0].rank,
    burnInfo.editions[0].total,
    rows[0].price,
    rows[0].currency,
    rows[0].currency_mulitplier,
    eurCentPrice,
    burnInfo.dns,
    rows[0].collector_name,
  );
}

async function regenInvoice(txType, txHash) {
  const [rows] = await sql.query(
    `SELECT invoice_id, edition_id, rank, price,
            currency, currency_multiplier, eur_cent_price,
            transaction_date, collector.name collector_name
     FROM burn_purchase, collector
     WHERE transaction_hash=${txHash}
     AND payment_scope=?
     AND collector.id=buyer_id`,
    [txType],
  );
  if (rows.length !== 1) {
    throw new NotFoundError(`No purchase for ${txType}/${txHash}`);
  }
  const invoiceId = rows[0].invoice_id;
  if (invoiceId === null) {
    throw new NotFoundError(
      `Cannot regenerate non-existent invoice for ${txType}/${txHash}.`,
    );
  }
  const burnInfo = await burnSvc.getBurnInfo(rows[0].edition_id, rows[0].rank);
  await assetSvc.generateInvoice(
    invoiceId,
    rows[0].transaction_date,
    txHash.slice(2),
    burnInfo.name,
    burnInfo.editions[0].rarenesscode,
    burnInfo.editions[0].burns[0].rank,
    burnInfo.editions[0].total,
    rows[0].price,
    rows[0].currency,
    rows[0].currency_multiplier,
    rows[0].eur_cent_price,
    burnInfo.dns,
    rows[0].collector_name,
  );
}

async function revealPurchase(contractId, oldNftId, newNftId, editionId, rank) {
  const [rows] = await sql.query(
    `SELECT transaction_hash, transaction_date, eur_cent_price, price, currency,
            currency_multiplier, collector.name collector_name
     FROM burn_purchase, collector
     WHERE burn_purchase.contract_id=?
     AND burn_purchase.nft_id=${oldNftId}
     AND collector.id=buyer_id`,
    [contractId],
  );
  if (rows.length > 1) {
    throw new TechnicalError(
      `Too many purchases to reveal ${contractId}/${oldNftId}`,
    );
  } else if (rows.length === 0) {
    logger.info(`No purchase when revealing burn ${contractId}/${oldNftId}`);
    return;
  }
  let invoiceId = null;
  let burnP = null;
  if (rows[0].eur_cent_price) {
    burnP = burnSvc.getBurnInfo(editionId, rank);
    invoiceId = await idSvc.getInvoiceId();
  } else {
    logger.info(`No EUR => no invoice for ${contractId}/${oldNftId}`);
  }
  const resetContract = (newNftId === null) ? ', contract_id=NULL' : '';
  const [res] = await sql.query(
    `UPDATE burn_purchase
     SET edition_id=?, rank=?, invoice_id=?, nft_id=${newNftId}${resetContract}
     WHERE contract_id=? AND nft_id=${oldNftId}`,
    [editionId, rank, invoiceId, contractId],
  );
  sql.checkUpdateResult(
    res,
    `reveal purchase (${editionId}/${rank}, inv=${invoiceId}, nft=${newNftId}) for ${contractId}/${oldNftId}`,
  );
  if (invoiceId !== null) {
    const burnInfo = await burnP;
    await assetSvc.generateInvoice(
      invoiceId,
      rows[0].transaction_date,
      rows[0].transaction_hash.toString('hex'),
      burnInfo.name,
      burnInfo.editions[0].rarenesscode,
      burnInfo.editions[0].burns[0].rank,
      burnInfo.editions[0].total,
      rows[0].price,
      rows[0].currency,
      rows[0].currency_mulitplier,
      rows[0].eur_cent_price,
      burnInfo.dns,
      rows[0].collector_name,
    );
  }
}

export default {
  NotForSaleError,
  InvalidTokenError,
  AlreadyMintedError,
  NotOwnerError,
  NoWalletError,
  purchaseToken,
  unrevealedPurchaseToken,
  fiatPurchaseToken,
  unrevealedFiatPurchaseToken,
  validateFiatPurchaseToken,
  recordETHPurchase,
  setETHPurchaseEuroPrice,
  recordEURPurchase,
  recordUnrevealedEURPurchase,
  revealPurchase,
  mintOwned,
  regenInvoice,
};
