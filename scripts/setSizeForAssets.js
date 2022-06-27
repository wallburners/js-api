import path from 'path';
import { stat } from 'fs/promises';

import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import web3 from '../utils/web3.js';

import config from '../config.js';

async function setAssetSize(editionId, rank, name) {
  const fullName = rank === 0 ? `${name}` : `${rank}-${name}`;
  const fileName = path.join(
    config.asset.folder,
    'private',
    editionId.toString(),
    fullName,
  );
  const { size } = await stat(fileName);
  logger.debug(`${editionId}/${rank}/${name} is ${size}B large`);
  const [res] = await sql.query(
    'UPDATE asset SET size_bytes=? WHERE edition_id=? AND rank=? AND name=?',
    [size, editionId, rank, name],
  );
  sql.checkUpdateResult(
    res,
    `set size_bytes to ${size} for asset ${editionId}/${rank}/${name}`,
  );
}

(async () => {
  const [rows] = await sql.query(
    'SELECT edition_id, rank, name, size_bytes FROM asset',
  );
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.size_bytes > 0) {
      logger.debug(`Size known for ${row.edition_id}/${row.rank}/${row.name}`);
    } else {
      //  eslint-disable-next-line no-await-in-loop
      await setAssetSize(row.edition_id, row.rank, row.name);
    }
  }
  sql.end();
  web3.end();
})(process.argv);
