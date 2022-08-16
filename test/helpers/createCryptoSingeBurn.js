import crypto from 'crypto';

import sql from '../../utils/db.js';

import burnSvc from '../../services/BurnService.js';

const cryptoSingeContractId = 3;

async function createCryptoSingeBurn(account) {
  let nftId;
  while (nftId === undefined) {
    nftId = `0x${'0'.repeat(60)}${crypto.randomBytes(2).toString('hex')}`;
    // eslint-disable-next-line no-await-in-loop
    const [rows] = await sql.query(
      `SELECT 'b' FROM burn WHERE nft_id=${nftId} AND contract_id=?
       UNION
       SELECT 'pb' FROM pending_burn WHERE nft_id=${nftId} AND contract_id=?`,
      [cryptoSingeContractId, cryptoSingeContractId],
    );
    if (rows.length > 0) {
      // Try again.
      nftId = undefined;
    }
  }
  await burnSvc.createBurnOnMint(cryptoSingeContractId, nftId, account);
  return nftId;
}

export default createCryptoSingeBurn;
