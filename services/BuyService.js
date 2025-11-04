import config from '../config.js';
import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import cipher from '../utils/cipher.js';
import mail from '../utils/mail.js';
import LN from '../utils/LanguageNegotiator.js';

import NotFoundError from '../utils/NotFoundError.js';
import TechnicalError from '../utils/TechnicalError.js';

import { getConfig } from '../resources/brand-config.js';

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
class CannotGenerateInvoiceError extends Error {}

async function signPriceWithAccount(
  contract,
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
  const chainId = await contract.getChainId();
  const hashedName = contract.soliditySha3({ t: 'string', v: domainName });
  const hashedVersion = contract.soliditySha3({ t: 'string', v: '1' });
  let typeHash = contract.soliditySha3({
    t: 'string',
    v: 'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)',
  });
  const domainHash = contract.soliditySha3(
    { t: 'bytes32', v: typeHash },
    { t: 'bytes32', v: hashedName },
    { t: 'bytes32', v: hashedVersion },
    { t: 'uint256', v: chainId },
    { t: 'bytes32', v: contract.padLeft(contractAddr, 64) },
  );
  typeHash = contract.soliditySha3({
    t: 'string',
    v: 'SP(uint256 tokenId,uint256 price,address owner,address buyer,uint256 deadline,uint256 cutAmount,address cutAccount)',
  });
  const structHash = contract.soliditySha3(
    { t: 'bytes32', v: typeHash },
    { t: 'uint256', v: tokenId },
    { t: 'uint256', v: price },
    { t: 'bytes32', v: contract.padLeft(owner, 64) },
    { t: 'bytes32', v: contract.padLeft(buyer, 64) },
    { t: 'uint256', v: deadline },
    { t: 'uint256', v: cutAmount },
    { t: 'bytes32', v: contract.padLeft(cutAccount, 64) },
  );
  const hashTypedDataV4 = contract.soliditySha3(
    { t: 'bytes', v: '0x1901' },
    { t: 'bytes32', v: domainHash },
    { t: 'bytes32', v: structHash },
  );
  const { signature } = await contract.sign(
    hashTypedDataV4,
    `0x${config.eth.burn_op_private_key_hex}`,
  );
  logger.debug(`Signing ${hashTypedDataV4} with burn_op priv key`);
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
  const [rows] = await sql.query(
    `SELECT nft_id, wei_price, eur_cent_price, drop_date,
     artwork_id, artwork.contract_id, contract.name contract_name,
     contract_addr, secondary_sales_addr, symbol, owner_id,
     pending_owner.eth_addr pending_owner_addr,
     edition.max_mint_per_account edition_max_mint,
     artwork.max_mint_per_account work_max_mint,
     ( SELECT COUNT(*) FROM burn_purchase WHERE seller_id IS NULL
       AND burn_purchase.edition_id=edition.id
       AND buyer_id=? ) edition_mints,
     ( SELECT COUNT(*) FROM burn_purchase, edition e
       WHERE seller_id IS NULL
       AND burn_purchase.edition_id=e.id
       AND e.artwork_id=artwork.id
       AND buyer_id=? ) work_mints
     FROM edition, artwork, contract, burn
     LEFT JOIN pending_owner
     ON pending_owner.edition_id=burn.edition_id
     AND pending_owner.rank=burn.rank
     WHERE burn.edition_id=? AND burn.rank = ?
     AND edition.id=burn.edition_id
     AND artwork.id=edition.artwork_id
     AND artwork.contract_id=contract.id`,
    [buyerId, buyerId, editionId, rank],
  );
  const whitelistArray = await wlP;
  if (rows.length === 0) {
    throw new NotFoundError(`No burn for ${editionId}/${rank}`);
  }
  const dropDate = rows[0].drop_date;
  const dualPrice = await fiatPriceSvc.getDualPrice(
    rows[0].wei_price,
    rows[0].symbol,
    rows[0].eur_cent_price,
  );
  let weiPrice = dualPrice.wei;
  let eurCentPrice = dualPrice.eurCent;
  logger.debug(`Found ${whitelistArray.length} whitelists`);
  const now = Date.now();
  let whitelistId = null;
  const firstSale = rows[0].owner_id === null
    && rows[0].pending_owner_addr === null;
  // Whitelists do not apply to secondary sales.
  if (whitelistArray.length !== 0 && firstSale) {
    //  Get cheapest price from whitelists.
    whitelistArray.forEach((wl) => {
      if (weiPrice === null || BigInt(weiPrice) > BigInt(wl.price)) {
        weiPrice = wl.price;
        eurCentPrice = wl.eurcentprice;
        whitelistId = wl.whitelistid;
        logger.info(`Using price ${weiPrice} from whitelist ${whitelistId}`);
      }
    });
  } else if (weiPrice === null || (dropDate && dropDate.getTime() > now)) {
    throw new NotForSaleError(`Burn ${editionId}/${rank} is not for sale.`);
  }
  // Limit on minting applies only to first sales
  const {
    edition_max_mint: editionMaxMint,
    edition_mints: editionMints,
    work_max_mint: workMaxMint,
    work_mints: workMints,
  } = rows[0];
  if (firstSale) {
    if (editionMaxMint > 0 && editionMints >= editionMaxMint) {
      const err = new NotForSaleError(
        `Cannot buy ${editionId}/${rank}. No more than ${editionMaxMint} mints per edition. You have ${editionMints}.`,
      );
      err.max = editionMaxMint;
      err.maxtype = 'edition';
      throw err;
    }
    if (workMaxMint > 0 && workMints >= workMaxMint) {
      const err = new NotForSaleError(
        `Cannot buy ${editionId}/${rank}. No more than ${workMaxMint} mints per work. You have ${workMints}.`,
      );
      err.max = workMaxMint;
      err.maxtype = 'work';
      throw err;
    }
  }
  const tokenId = Burn.toBurnId(editionId, rank);
  const contractId = rows[0].contract_id;
  let owner;
  const nftMinted = rows[0].nft_id !== null;
  const cInfo = await contractSvc.getContractById(contractId);
  const contract = await cInfo.smartContract();
  if (nftMinted) {
    owner = await contract.ownerOf(tokenId);
  } else {
    logger.info(`Selling non-minted burn : ${editionId}/${rank}`);
    // Anything but a valid address will fail here, so use the contract one.
    owner = contract.address;
  }
  const deadline = now + 120 * 1000;
  let royalty = '0';
  if (rows[0].owner_id !== null) {
    // 5%
    royalty = (BigInt(weiPrice) / 20n).toString();
  }
  return {
    tokenId,
    weiPrice,
    eurCentPrice,
    whitelistId,
    contractAddr: rows[0].contract_addr.toString('hex'),
    secondarySales: `0x${rows[0].secondary_sales_addr.toString('hex')}`,
    contractName: rows[0].contract_name,
    owner,
    royalty,
    deadline,
    nftMinted,
    ownerId: rows[0].owner_id,
    contractId,
    symbol: rows[0].symbol,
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
  const cInfo = await contractSvc.getContractById(saleInfo.contractId);
  const signature = await signPriceWithAccount(
    await cInfo.smartContract(),
    saleInfo.contractName,
    `0x${saleInfo.contractAddr}`,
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
    pricetag: priceTag(cInfo.symbol, saleInfo.weiPrice),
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
  const cInfo = await contractSvc.getContractById(contractId);
  // Anything but a valid address will fail here, so use the contract one.
  const owner = cInfo.addr;
  const deadline = now + 120 * 1000;
  const royalty = '0';
  const contractAddr = rows[0].contract_addr.toString('hex');
  const secondarySales = `0x${rows[0].secondary_sales_addr.toString('hex')}`;
  const signature = await signPriceWithAccount(
    await cInfo.smartContract(),
    rows[0].contract_name,
    `0x${contractAddr}`,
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
    pricetag: priceTag(cInfo.symbol, price),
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
  const eurocentprice = saleInfo.eurCentPrice;
  const toSign = [Date.now(), eurocentprice, saleInfo.weiPrice,
    saleInfo.ownerId, buyerId, 'B', editionId, rank].join('-');
  await banP;
  return {
    eurocentprice,
    pricetag: `${priceTag(saleInfo.symbol, saleInfo.weiPrice)}`,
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
      contract_addr, secondary_sales_addr, symbol, owner_eth_addr, owner_id,
      artwork.max_mint_per_account work_max_mint, prereveal_eur_cent_price,
      ( SELECT COUNT(*) FROM burn_purchase, pending_burn
        WHERE seller_id IS NULL
        AND burn_purchase.contract_id=pending_burn.contract_id
        AND burn_purchase.nft_id=pending_burn.nft_id
        AND pending_burn.artwork_id=artwork.id
        AND buyer_id=? ) work_mints
      FROM pending_burn, artwork, contract
      WHERE artwork_id=?
      AND artwork.id=pending_burn.artwork_id
      AND artwork.contract_id=contract.id`, [buyerId, workId]);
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
  const dualPrice = await fiatPriceSvc.getDualPrice(
    onSale.prereveal_wei_price,
    onSale.symbol,
    onSale.prereveal_eur_cent_price,
  );
  let weiPrice = dualPrice.wei;
  let eurCentPrice = dualPrice.eurCent;
  let wlId;
  if (whitelistArray.length !== 0) {
    //  Get cheapest price from whitelists.
    whitelistArray.forEach((wl) => {
      if (BigInt(weiPrice) > BigInt(wl.price)) {
        weiPrice = wl.price;
        eurCentPrice = wl.eurcentprice;
        wlId = wl.whitelistid;
      }
    });
    logger.info(`Using price ${weiPrice} from whitelist ${wlId}`);
  } else if (weiPrice === null || (dropDate && dropDate.getTime() > now)) {
    throw new NotForSaleError(`Unrevealed burn ${workId} is not for sale.`);
  }
  const {
    work_max_mint: workMaxMint,
    work_mints: workMints,
  } = rows[0];
  if (workMaxMint > 0 && workMints >= workMaxMint) {
    const err = new NotForSaleError(
      `Cannot buy unrevealed ${workId}. No more than ${workMaxMint} mints per work. You have ${workMints}.`,
    );
    err.max = workMaxMint;
    err.maxtype = 'work';
    throw err;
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
    weiPrice,
    eurCentPrice,
    owner,
    deadline,
    contractId,
    workRank: onSale.artwork_rank,
    ownerId: onSale.owner_id,
    whitelisted,
    symbol: onSale.symbol,
  };
}

async function unrevealedPurchaseToken(workId, buyerAddr, buyerId) {
  const saleInfo = await unrevealedSaleInfo(workId, buyerId);
  const cInfo = await contractSvc.getContractById(saleInfo.contractId);
  const signature = await signPriceWithAccount(
    await cInfo.smartContract(),
    saleInfo.contractName,
    `0x${saleInfo.contractAddr}`,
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
    pricetag: priceTag(saleInfo.symbol, saleInfo.weiPrice),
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
  const eurocentprice = saleInfo.eurCentPrice;
  const toSign = [Date.now(), eurocentprice, saleInfo.weiPrice,
    saleInfo.ownerId, buyerId, 'U', workId, saleInfo.workRank,
    saleInfo.contractId, saleInfo.nftId].join('-');
  return {
    eurocentprice,
    pricetag: `${priceTag(saleInfo.symbol, saleInfo.weiPrice)}`,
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

/**
 * @returns true iff one line was inserted (purchase not present yet).
 */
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
) {
  const query = `INSERT INTO burn_purchase
                   (payment_scope, transaction_hash, contract_id, nft_id,
                    edition_id, rank,
                    price, currency_multiplier, currency, eur_cent_price,
                    buyer_id, seller_id)
                 VALUES (?, ${txHash}, ?, ${tokenId ?? 'NULL'},
                         ?, ?,
                         ?, ?, ?, ?,
                         ?, ?)`;
  logger.debug(`Recording purchase with ${query}`);
  let res;
  try {
    [res] = await sql.query(
      query,
      [paymentScope, contractId,
        editionId, rank,
        price, currencyMultiplier, currency, eurCentPrice,
        buyerId, sellerId],
    );
  } catch (err) {
    if (!err.message.startsWith('Duplicate entry')) {
      throw err;
    } else {
      return false;
    }
  }
  sql.checkInsertNoDupResult(res, `record purchase ${txHash}`);
  return res.affectedRows === 1;
}

function sendPurchaseEmail(collInfo, burnInfo) {
  const ln = new LN(collInfo.language, collInfo.dns);
  const mailCustomer = ln.bestForKey('purchasemail');
  mail.send({
    from: getConfig(collInfo.dns, 'mailfrom'),
    to: collInfo.email,
    subject: mailCustomer.subject,
    html: mailCustomer.html(collInfo, burnInfo),
  });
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
  const buyer = await collectorSvc.getCollectorByWalletAndDomain(
    buyerAddr,
    dns,
  );
  const { id: sellerId } = sellerAddr === null ? { id: null }
    : await collectorSvc.getCollectorByWalletAndDomain(sellerAddr, dns);
  let editionId = null;
  let rank = null;
  let workId = null;
  let burnInfo;
  try {
    burnInfo = await burnSvc.getBurnInfoByContractAndNFT(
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
      `SELECT artwork_id, artwork.name FROM pending_burn, contract, artwork
       WHERE pending_burn.nft_id=${tokenId}
       AND pending_burn.contract_id=contract.id
       AND artwork.id=artwork_id
       AND contract.contract_addr=${cAddr}`,
    );
    workId = pB[0].artwork_id;
    logger.debug(
      `Burn ${cAddr}/${tokenId} is pending for w=${workId}.`,
    );
    burnInfo = { id: workId, name: pB[0].name };
  }
  const firstRecord = await recordPurchase(
    'ethereum',
    txHash,
    contractId,
    tokenId,
    editionId,
    rank,
    sellerId,
    buyer.id,
    weiPrice,
    18,
    'ETH',
    null,
  );
  if (firstRecord) {
    sendPurchaseEmail(buyer, burnInfo);
  }
  return {
    buyerId: buyer.id,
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
  const {
    contractid: contractId,
    tokenid: tokenId,
  } = await burnSvc.getContractAndNFT(editionId, rank);
  const firstRecord = await recordPurchase(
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
  );
  if (firstRecord) {
    const [burnInfo, buyer] = await Promise.all([
      burnSvc.getBurnInfo(editionId, rank),
      collectorSvc.getCollectorById(buyerId),
    ]);
    sendPurchaseEmail(buyer, burnInfo);
  }
}

async function recordUnrevealedEURPurchase(
  paymentId,
  contractId,
  tokenId,
  sellerId,
  buyerId,
  eurCentPrice,
) {
  const firstRecord = await recordPurchase(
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
  );
  if (firstRecord) {
    const [buyer, [pB]] = await Promise.all([
      collectorSvc.getCollectorById(buyerId),
      sql.query(
        `SELECT artwork_id, artwork.name FROM pending_burn, artwork
         WHERE pending_burn.nft_id=${tokenId}
         AND pending_burn.contract_id=?
         AND artwork.id=artwork_id`,
        [contractId],
      ),
    ]);
    const burnInfo = { id: pB[0].artwork_id, name: pB[0].name };
    sendPurchaseEmail(buyer, burnInfo);
  }
  // Invoices to generate on reveal if purchase was in EUR (cannot do earlier).
}

async function setEuroPrice(txHash, price, symbol, transactionDate) {
  const eurCentPrice = await fiatPriceSvc.getEuroCentPrice(
    price,
    symbol,
    transactionDate,
  );
  const [res] = await sql.query(
    `UPDATE burn_purchase SET eur_cent_price=?
     WHERE transaction_hash=${txHash} AND payment_scope='ethereum'`,
    [eurCentPrice],
  );
  sql.checkUpdateResult(
    res,
    `set EUR=${eurCentPrice} for ethereum/${txHash}`,
  );
  return eurCentPrice;
}

async function invoice(txType, txHash) {
  const [rows] = await sql.query(
    `SELECT invoice_id, edition_id, rank, price,
            currency, currency_multiplier, eur_cent_price,
            transaction_date, collector.name collector_name, res_folder,
            symbol, contract.invoicer_id, seller_id
     FROM collector, burn_purchase, edition, artwork, contract, invoicer
     WHERE transaction_hash=${txHash}
     AND payment_scope=?
     AND collector.id=buyer_id
     AND edition.id=edition_id
     AND artwork.id=artwork_id
     AND contract.id=artwork.contract_id
     AND invoicer.id=contract.invoicer_id`,
    [txType],
  );
  if (rows.length !== 1) {
    //  This happens also for unrevealed burns. Invoice generation must
    // wait after reveal.
    throw new NotFoundError(`No purchase for ${txType}/${txHash}`);
  }
  if (rows[0].price === '0') {
    throw new CannotGenerateInvoiceError(`${txType}/${txHash} price is 0`);
  }
  if (rows[0].seller_id !== null) {
    throw new CannotGenerateInvoiceError(`${txType}/${txHash} is 2ndary sale`);
  }
  let eurCentPrice = rows[0].eur_cent_price;
  if (eurCentPrice === null && txType === 'ethereum') {
    eurCentPrice = await setEuroPrice(
      txHash,
      rows[0].price,
      rows[0].symbol,
      rows[0].transaction_date,
    );
  }
  let invoiceId = rows[0].invoice_id;
  if (invoiceId !== null) {
    logger.debug(
      `${txType}/${txHash} already has invoice ID ${invoiceId}. Regenerating.`,
    );
  } else {
    const invoicerId = rows[0].invoicer_id;
    invoiceId = await idSvc.getInvoiceId(invoicerId);
    const [res] = await sql.query(
      `UPDATE burn_purchase SET invoice_id=?, invoicer_id=?
       WHERE transaction_hash=${txHash} AND payment_scope=?`,
      [invoiceId, invoicerId, txType],
    );
    sql.checkUpdateResult(
      res,
      `set invoice=${invoicerId}/${invoiceId} for ${txType}/${txHash}`,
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
    eurCentPrice,
    rows[0].res_folder,
    rows[0].collector_name,
  );
}

async function pendingInvoices() {
  const [rows] = await sql.query(
    `SELECT payment_scope, transaction_hash
     FROM burn_purchase
     WHERE invoice_id IS NULL
     AND edition_id IS NOT NULL`,
  );
  for (let i = 0; i < rows.length; i++) {
    try {
      // eslint-disable-next-line no-await-in-loop
      await invoice(
        rows[i].payment_scope,
        `0x${rows[i].transaction_hash.toString('hex')}`,
      );
    } catch (err) {
      if (err instanceof CannotGenerateInvoiceError) {
        logger.warn(`No invoice: ${err.message}`);
      } else {
        throw err;
      }
    }
  }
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
  const resetContract = (newNftId === null) ? ', contract_id=NULL' : '';
  const [res] = await sql.query(
    `UPDATE burn_purchase
     SET edition_id=?, rank=?, nft_id=${newNftId}${resetContract}
     WHERE contract_id=? AND nft_id=${oldNftId}`,
    [editionId, rank, contractId],
  );
  sql.checkUpdateResult(
    res,
    `reveal purchase (${editionId}/${rank}, nft=${newNftId}) for ${contractId}/${oldNftId}`,
  );
}

export default {
  NotForSaleError,
  InvalidTokenError,
  AlreadyMintedError,
  NotOwnerError,
  NoWalletError,
  CannotGenerateInvoiceError,
  purchaseToken,
  unrevealedPurchaseToken,
  fiatPurchaseToken,
  unrevealedFiatPurchaseToken,
  validateFiatPurchaseToken,
  recordETHPurchase,
  recordEURPurchase,
  recordUnrevealedEURPurchase,
  revealPurchase,
  mintOwned,
  invoice,
  pendingInvoices,
  signPriceWithAccount,
};
