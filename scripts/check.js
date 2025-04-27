import fs from 'fs';
import path from 'path';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import { scriptEnd } from '../utils/script.js';

(async () => {
  const dir = path.join('sql', 'check');
  fs.readdir(dir, async (err, files) => {
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (f.slice(-4) === '.sql') {
        logger.debug(`Running SQL script ${f}`);
        const query = fs.readFileSync(path.join(dir, f), { encoding: 'utf-8' });
        // eslint-disable-next-line no-await-in-loop
        const [rows] = await sql.query(query);
        if (rows.length === 0) {
          logger.info(`Everything OK with ${f}`);
        } else {
          logger.error(
            `There is a problem with ${f}. Found:\n${JSON.stringify(rows)}`,
          );
        }
      } else {
        logger.warn(`Script ${f} ignored`);
      }
    }
    scriptEnd();
  });
})(process.argv);
