import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';
import artworkSvc from '../services/ArtworkService.js';

function help() {
  process.stdout.write('node scripts/deleteArtwork.js artworkId');
  sql.end();
  web3.end();
}

(async (argv) => {
  if (argv.length !== 3) {
    help();
    return;
  }

  const artworkId = parseInt(argv[2], 10);
  logger.info(`Deleting work ${artworkId}.`);
  await sql.runWithCnx(async () => {
    await artworkSvc.deleteArtwork(artworkId);
  });
  logger.info('Artwork deleted.');
  sql.end();
  web3.end();
})(process.argv);
