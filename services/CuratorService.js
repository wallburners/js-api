import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import idSvc from './IDService.js';
import imgSvc from './ImgService.js';
import socialJsonSvc from './SocialJsonService.js';
import sqlSnippet from './SQLSnippet.js';

class CuratorInfo {
  constructor(oneRow) {
    this.id = oneRow.id;
    this.dns = oneRow.dns;
    this.img = imgSvc.curatorImg(oneRow.id, oneRow.dns);
    this.name = oneRow.name;
    this.description = JSON.parse(oneRow.description);
    this.social = oneRow.social_json ? JSON.parse(oneRow.social_json) : {};
    this.workscount = parseInt(oneRow.works_count, 10);
    if (oneRow.tags === null) {
      this.tags = [];
    } else {
      this.tags = JSON.parse(oneRow.tags).map((o) => o.t);
    }
  }
}

async function getCuratorById(curatorId) {
  const query = `SELECT id, dns, name, description, social_json,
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

async function createCurator(createParam) {
  const newId = await idSvc.getId('curator');
  const [res] = await sql.query(
    `INSERT INTO curator (id, dns, name, description)
        VALUES (?, ?, ?, ?)`,
    [
      newId, createParam.dns, createParam.name,
      JSON.stringify(createParam.description),
    ],
  );
  sql.checkInsertNoDupResult(
    res,
    `insert curator ${newId} - ${JSON.stringify(createParam)}`,
  );
  const newCuratorInfo = await getCuratorById(newId);
  return newCuratorInfo;
}

async function setSocialMedia(curatorId, media, profile) {
  await socialJsonSvc.setCuratorSocial(curatorId, media, profile);
  return getCuratorById(curatorId);
}

async function removeSocialMedia(curatorId, media) {
  await socialJsonSvc.removeCuratorSocial(curatorId, media);
  return getCuratorById(curatorId);
}

export default {
  getCuratorById, createCurator, setSocialMedia, removeSocialMedia,
};
