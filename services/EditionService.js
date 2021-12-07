import logger from '../utils/logger.js';
import sql from '../utils/db.js';
import TechnicalError from '../utils/TechnicalError.js';

import idSvc from './IDService.js';

async function createEdition(createParam) {
  const newId = await idSvc.getId('edition');
  logger.debug(`Creating edition with id ${newId}`);
  const [res] = await sql.query(
    `INSERT INTO edition (id, artwork_id, name, description)
        VALUES (?, ?, ?, ?)`,
    [newId, createParam.artworkId,
      createParam.name, JSON.stringify(createParam.description),
    ],
  );
  if (res.affectedRows !== 1) {
    throw new TechnicalError(
      `Unable to insert edition ${newId} for ${createParam.artworkId}`,
    );
  }
  return newId;
}

export default { createEdition };
