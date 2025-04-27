import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import { scriptEnd } from '../utils/script.js';
import artworkSvc from '../services/ArtworkService.js';

function help() {
  process.stdout.write('node scripts/deleteArtwork.js artworkId');
  scriptEnd();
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
  scriptEnd();
})(process.argv);
