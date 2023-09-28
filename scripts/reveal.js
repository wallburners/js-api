import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import revealSvc from '../services/RevealService.js';

function help() {
  process.stdout.write(
    `node scripts/reveal.js work_id [truerandom]
       where truerandom prevents giving away the most rare burns first
       if not sold out\n`,
  );
  sql.end();
  web3.end();
}

(async (argv) => {
  let workId;
  let truerandom;
  if (argv.length === 3) {
    workId = parseInt(argv[2], 10);
    truerandom = false;
  } else if (argv.length === 4 && argv[3] === 'truerandom') {
    workId = parseInt(argv[2], 10);
    truerandom = true;
  } else {
    help();
    return;
  }
  await sql.runWithCnx(async () => {
    await revealSvc.revealArtwork(workId, truerandom);
  });
  logger.info(`Work ${workId} revealed.`);
  sql.end();
  web3.end();
})(process.argv);
