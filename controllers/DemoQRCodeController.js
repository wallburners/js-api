import logger from '../utils/logger.js';
import web3 from '../utils/web3.js';
import LN from '../utils/LanguageNegotiator.js';

import transferSvc from '../services/BurnTransferService.js';
import burnSvc from '../services/BurnService.js';

import config from '../config.js';

const demo = {
  ladyk: 1,
  negroni: 38,
  martini: 39,
  'sgroppino-di-capri': 40,
  fizz: 41,
  tonic: 42,
  cameras: { editionId: 47, rank: 69 },
  ownlee: 151,
};

async function demoQRCode(req, res) {
  try {
    const burnToDemo = demo[req.query?.id ?? 'ladyk'] ?? 1;
    const editionId = burnToDemo.editionId ?? burnToDemo;
    const rank = burnToDemo.rank ?? 1;
    const { ownerId, nftId } = await burnSvc.getOwnerPriceAndNftId(
      editionId,
      rank,
    );
    const { hostnonce: nonce } = await transferSvc.initTransfer(
      editionId,
      rank,
      ownerId,
      new LN(req),
    );
    let signedNonce = `${nonce}-`;
    if (nftId) {
      //   This will produce an invalid signed if the owner is not
      //  burnOp.
      const signed = await web3.eth.accounts.sign(
        nonce,
        config.eth.burn_op_private_key_hex,
      );
      signedNonce += signed.signature;
    }
    const qrCode = encodeURIComponent(signedNonce);
    if (req.query?.data !== undefined) {
      res.send(qrCode);
    } else {
      res.redirect(302, `/api/v2/qr?d=${qrCode}`);
    }
  } catch (err) {
    logger.error(err);
    logger.error(`Error stack: ${err.stack}`);
    res.status(500).send([{ message: err.message }]);
  }
}

export default demoQRCode;
