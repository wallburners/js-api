import logger from '../utils/logger.js';

import config from '../config.js';

async function getContractMetadata(req, res) {
  try {
    const metadata = {
      name: 'Wall Burners',
      description: 'Official digital editions of real-life artworks certified by the most thrilling street artists. Not just NFTs. Beautiful, ultra-high-quality, interactive collectibles.',
      image: 'https://wallburners.art/img/wallburners-contract.png',
      external_link: 'https://wallburners.art',
      seller_fee_basis_points: 250, //  This is 2.5%
      fee_recipient: config.eth.secondary_sale_account,
    };
    res.send(metadata);
  } catch (err) {
    logger.err(err.stack);
    res.status(500).send([{ message: err.message }]);
  }
}

export default getContractMetadata;
