import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import assetSvc from './AssetService.js';

class TagInfo {
  constructor(row) {
    this.tag = row.tag;
    this.name = row.name;
    this.img = assetSvc.tagImg(row.tag);
    if (row.url !== null) {
      this.url = row.url;
    }
    if (row.description !== null) {
      this.description = JSON.parse(row.description);
    }
    if (row.drop_date !== null) {
      const tsMilli = row.drop_date.getTime();
      if (tsMilli > Date.now()) {
        this.droptimestamp = tsMilli / 1000;
      }
    }
  }
}

async function getTagInfo(tag) {
  const [rows] = await sql.query(
    'SELECT tag, name, url, description, drop_date FROM tag WHERE tag=?',
    [tag],
  );
  if (rows.length === 0) {
    throw new NotFoundError(`No extra information for tag: ${tag}`);
  }
  if (rows.length > 1) {
    logger.warn(`Too many rows for tag ${tag}, using first only`);
  }
  return new TagInfo(rows[0]);
}

async function addTag(entity, id, tag) {
  if (!['artwork', 'collector', 'curator', 'artist'].includes(entity)) {
    throw new NotFoundError(`Unknon entity for adding tag: ${entity}`);
  }
  try {
    const [res] = await sql.query(
      `INSERT INTO ${entity}_tag (${entity}_id, tag) VALUES (?, ?)`,
      [id, tag],
    );
    sql.checkInsertNoDupResult(res, `new ${entity} tag ${id}/${tag}`);
    logger.debug(`added tag ${tag} to ${entity}/${id}`);
  } catch (err) {
    //  Duuplicate entry is fine: tag already present : keep it.
    if (err.message.startsWith('Duplicate entry')) {
      logger.warn(`${entity} ${id} already has tag ${tag}`);
    } else if (err.message.match(/foreign key constraint fails.*_id/)) {
      throw new NotFoundError(`No ${entity} for ${id}`);
    } else {
      throw err;
    }
  }
}

async function removeTag(entity, id, tag) {
  if (!['artwork', 'collector', 'curator', 'artist'].includes(entity)) {
    throw new NotFoundError(`Unknon entity for removing tag: ${entity}`);
  }
  const [res] = await sql.query(
    `DELETE FROM ${entity}_tag WHERE ${entity}_id=? AND tag=?`,
    [id, tag],
  );
  logger.debug(
    `rm tag ${entity} ${id}/${tag}: ${res.changedRows}/${res.affectedRows}`,
  );
}

async function addArtworkTag(artworkId, tag) {
  await addTag('artwork', artworkId, tag);
}

async function removeArtworkTag(artworkId, tag) {
  await removeTag('artwork', artworkId, tag);
}

async function addCollectorTag(collectorId, tag) {
  await addTag('collector', collectorId, tag);
}

async function removeCollectorTag(collectorId, tag) {
  await removeTag('collector', collectorId, tag);
}

async function addCuratorTag(curatorId, tag) {
  await addTag('curator', curatorId, tag);
}

async function removeCuratorTag(curatorId, tag) {
  await removeTag('curator', curatorId, tag);
}

async function addArtistTag(artistId, tag) {
  await addTag('artist', artistId, tag);
}

async function removeArtistTag(artistId, tag) {
  await removeTag('artist', artistId, tag);
}

async function createTagInfo(tag, createParam) {
  const name = createParam.name ? createParam.name : tag;
  const description = createParam.description ? createParam.description : {};
  const [res] = await sql.query(
    `INSERT INTO tag (tag, name, url, description, drop_date)
        VALUES (?, ?, ?, ?, ?)`,
    [
      tag, name, createParam.url, JSON.stringify(description),
      createParam.dropdate,
    ],
  );
  sql.checkInsertNoDupResult(
    res,
    `insert tag info ${tag} - ${JSON.stringify(createParam)}`,
  );
  return getTagInfo(tag);
}

async function getTagList(search, offset, limit) {
  const [rows] = await sql.query(
    `SELECT DISTINCT tag FROM (
       SELECT tag FROM artwork_tag
       UNION
       SELECT tag FROM artist_tag
       UNION
       SELECT tag FROM curator_tag
       UNION
       SELECT tag FROM collector_tag
     ) t WHERE tag like ? LIMIT ? OFFSET ?`,
    [`%${search}%`, limit, offset ?? 0],
  );
  return rows.map((r) => r.tag);
}

export default {
  getTagList,
  getTagInfo,
  createTagInfo,
  addArtworkTag,
  removeArtworkTag,
  addCollectorTag,
  removeCollectorTag,
  addCuratorTag,
  removeCuratorTag,
  addArtistTag,
  removeArtistTag,
};
