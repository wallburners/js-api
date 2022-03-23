import qr from 'qr-image';
import sharp from 'sharp';

import logger from '../utils/logger.js';

async function qrCode(req, res) {
  const data = req.swagger.params.d.value;
  const size = req.swagger.params.s.value ?? 200;

  try {
    const toOverlay = await sharp('resources/just-logo.png').resize({
      width: Math.floor(size / 4),
    }).flatten({ background: '#FFFFFF' }).toBuffer();
    const transform = sharp().resize({ width: size }).composite([
      { input: toOverlay, gravity: 'center' },
    ]);
    qr.image(data, { ec_level: 'H' }).pipe(transform).pipe(res);
    res.status(200);
  } catch (err) {
    logger.error(err.stack);
    res.status(500).send([{ message: err.message }]);
  }
}

export default qrCode;
