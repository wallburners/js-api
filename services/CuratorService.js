import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';
import assetSvc from './AssetService.js';
import sqlSnippet from './SQLSnippet.js';

class CuratorInfo {
  constructor(oneRow) {
    this.id = oneRow.id;
    this.img = assetSvc.curatorImg(oneRow.id);
    this.name = oneRow.name;
    this.description = JSON.parse(oneRow.description);
    this.social = oneRow.social_json ? JSON.parse(oneRow.social_json) : {};
    this.workscount = parseInt(oneRow.works_count, 10);
    if (oneRow.tags === null) {
      this.tags = [];
    } else {
      this.tags = JSON.parse(oneRow.tags);
    }
  }
}

async function getCuratorById(curatorId) {
  const query = `SELECT id, name, description, social_json,
                        ( ${sqlSnippet.tagsForCurator} ) tags,
                        ( SELECT COUNT(*) FROM artwork
                          WHERE artwork.curator_id = curator.id ) works_count
                 FROM curator
                 WHERE id = ?`;
  logger.debug(`Getting curator ${curatorId} with ${query}`);
  const [rows] = await sql.query(query, [curatorId]);
  if (rows.length === 0) {
    throw new NotFoundError(`No curator for id ${curatorId}`);
  }
  if (rows.length > 1) {
    logger.error(`Too many curators for id ${curatorId})`);
  }
  return new CuratorInfo(rows[0]);
}

export default { getCuratorById };
