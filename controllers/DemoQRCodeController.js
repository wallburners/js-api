import logger from '../utils/logger.js';
import web3 from '../utils/web3.js';
import LN from '../utils/LanguageNegotiator.js';

import Burn from '../models/Burn.js';

import transferSvc from '../services/BurnTransferService.js';
import burnSvc from '../services/BurnService.js';

import config from '../config.js';

const demoEdition = {
  negroni: 38,
  martini: 39,
  'sgroppino-di-capri': 40,
  fizz: 41,
  tonic: 42,
};

async function demoQRCode(req, res) {
  try {
    const editionId = demoEdition[req.query?.id ?? 'ladyk'] ?? 1;
    const rank = 1;
    const burnId = Burn.toBurnId(editionId, rank);
    const userId = await burnSvc.getOwnerByEditionAndRank(editionId, rank);
    const { hostnonce: nonce } = await transferSvc.initTransfer(
      editionId,
      rank,
      userId,
      new LN(req),
    );
    //   This will produce an invalid signed if the owner is not
    //  burnOp.
    const signed = await web3.eth.accounts.sign(
      nonce,
      config.eth.burn_op_private_key_hex,
    );
    const qrCode = encodeURIComponent(`${nonce}-${signed.signature}-${burnId}`);
    res.redirect(302, `/api/v2/qr?d=${qrCode}`);
  } catch (err) {
    logger.error(err);
    logger.error(`Error stack: ${err.stack}`);
    res.status(500).send([{ message: err.message }]);
  }
}

export default demoQRCode;
