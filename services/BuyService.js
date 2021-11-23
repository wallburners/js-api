const config = require('../config');
const logger = require('../utils/logger');
const sql = require('../utils/db');
const web3 = require('../utils/web3');

const NotFoundError = require('../utils/NotFoundError');

class NotForSaleError extends Error {}
module.exports.NotForSaleError = NotForSaleError;

async function signPriceWithAccount(tokenId, price, owner, deadline) {
  logger.debug(`SP(${tokenId},${price},${owner},${deadline}`);
  const chainId = await web3.eth.getChainId();
  const hashedName = web3.utils.soliditySha3('Wallburners');
  const hashedVersion = web3.utils.soliditySha3({ t: 'string', v: '1' });
  let typeHash = web3.utils.soliditySha3(
    'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)',
  );
  const domainHash = web3.utils.soliditySha3(
    { t: 'bytes32', v: typeHash },
    { t: 'bytes32', v: hashedName },
    { t: 'bytes32', v: hashedVersion },
    { t: 'uint256', v: chainId },
    { t: 'bytes32', v: web3.utils.padLeft(config.eth.WB_address, 64) },
  );
  typeHash = web3.utils.soliditySha3('SP(uint256 tokenId,uint256 price,address owner,uint256 deadline)');
  const structHash = web3.utils.soliditySha3(
    { t: 'bytes32', v: typeHash },
    { t: 'uint256', v: tokenId },
    { t: 'uint256', v: price },
    { t: 'bytes32', v: web3.utils.padLeft(owner, 64) },
    { t: 'uint256', v: deadline },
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
  return openZeppelinSig;
}

module.exports.purchaseToken = async function purchaseToken(editionId, rank) {
  const [rows] = await sql.query(`SELECT nft_id, wei_price
      FROM burn WHERE edition_id=? AND rank = ?`, [editionId, rank]);
  if (rows.length === 0) {
    throw new NotFoundError(`No burn for ${editionId}/${rank}`);
  }
  const price = rows[0].wei_price;
  if (price === null) {
    throw new NotForSaleError(`Burn ${editionId}/${rank} is not for sale.`);
  }
  const tokenId = web3.utils.padLeft(
    web3.utils.numberToHex(editionId * 2 ** 32 + rank),
    64,
  );
  let owner;
  if (rows[0].nft_id === null) {
    logger.info(`Selling non-minted burn : ${editionId}/${rank}`);
    owner = web3.eth.accounts.privateKeyToAccount(
      config.eth.burn_op_private_key_hex,
    ).address;
  } else {
    owner = await web3.WBR.methods.ownerOf(tokenId).call();
  }
  const deadline = Date.now() + 120 * 1000;
  const signature = await signPriceWithAccount(
    tokenId,
    price,
    owner,
    deadline,
  );
  return {
    tokenId,
    price,
    owner,
    deadline,
    signature,
  };
};
