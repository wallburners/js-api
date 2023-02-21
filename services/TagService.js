import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

import imgSvc from './ImgService.js';

class TagInfo {
  constructor(row) {
    this.tag = row.tag;
    this.dns = row.dns;
    this.name = row.name;
    this.img = imgSvc.tagImg(row.tag, row.dns);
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

async function getTagInfo(tag, dns) {
  const [rows] = await sql.query(
    `SELECT tag, dns, name, url, description, drop_date
     FROM tag WHERE tag=? AND dns=?`,
    [tag, dns],
  );
  if (rows.length === 0) {
    throw new NotFoundError(`No extra information for tag: ${tag}/${dns}`);
  }
  if (rows.length > 1) {
    logger.warn(`Too many rows for tag ${tag}/${dns}, using first only`);
  }
  return new TagInfo(rows[0]);
}

async function addTag(entity, id, untrimmedTag) {
  const tag = untrimmedTag.trim();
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
    `INSERT INTO tag (tag, name, dns, url, description, drop_date)
        VALUES (?, ?, ?, ?, ?, ?)`,
    [
      tag, name, createParam.dns, createParam.url, JSON.stringify(description),
      createParam.dropdate,
    ],
  );
  sql.checkInsertNoDupResult(
    res,
    `insert tag info ${tag} - ${JSON.stringify(createParam)}`,
  );
  return getTagInfo(tag, createParam.dns);
}

async function getTagList(search, dns, offset, limit) {
  const [rows] = await sql.query(
    `SELECT DISTINCT tag FROM (
         SELECT tag, dns FROM artwork_tag, artwork, contract
         WHERE artwork_tag.artwork_id=artwork.id
         AND artwork.contract_id=contract.id
       UNION
         SELECT tag, dns FROM artist_tag, artist
         WHERE artist_tag.artist_id=artist.id
       UNION
         SELECT tag, dns FROM curator_tag, curator
         WHERE curator_tag.curator_id=curator.id
       UNION
         SELECT tag, dns FROM collector_tag, collector
         WHERE collector_tag.collector_id=collector.id
     ) t WHERE dns=? AND tag LIKE ? LIMIT ? OFFSET ?`,
    [dns, `%${search}%`, limit, offset ?? 0],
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
