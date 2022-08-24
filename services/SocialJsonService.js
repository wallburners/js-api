import sql from '../utils/db.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';

async function updateSocialJson(entity, id, media, profile) {
  if (!['collector', 'curator', 'artist'].includes(entity)) {
    throw new NotFoundError(`Unknon entity for social JSON: ${entity}`);
  }
  const [rows] = await sql.query(
    `SELECT social_json FROM ${entity} WHERE id=?`,
    [id],
  );
  if (rows.length === 0) {
    throw new NotFoundError(`No ${entity} for id ${id}`);
  }
  if (rows.length !== 1) {
    logger.error(`Too many social_json for ${entity} ${id}`);
  }
  const sjf = rows[0].social_json;
  const social = sjf === null ? {} : JSON.parse(sjf);
  if (profile === null) {
    delete social[media];
  } else {
    social[media] = profile;
  }
  const updQuery = `UPDATE ${entity} SET social_json=? WHERE id=?`;
  const [res] = await sql.query(
    updQuery,
    [JSON.stringify(social), id],
  );
  sql.checkUpdateResult(
    res,
    `set social ${JSON.stringify(social)} for ${entity} ${id}`,
  );
}

async function setCollectorSocial(collectorId, media, profile) {
  await updateSocialJson('collector', collectorId, media, profile);
}

async function removeCollectorSocial(collectorId, media) {
  await updateSocialJson('collector', collectorId, media, null);
}

async function setCuratorSocial(curatorId, media, profile) {
  await updateSocialJson('curator', curatorId, media, profile);
}

async function removeCuratorSocial(curatorId, media) {
  await updateSocialJson('curator', curatorId, media, null);
}

async function setArtistSocial(artistId, media, profile) {
  await updateSocialJson('artist', artistId, media, profile);
}

async function removeArtistSocial(artistId, media) {
  await updateSocialJson('artist', artistId, media, null);
}

export default {
  setCollectorSocial,
  removeCollectorSocial,
  setCuratorSocial,
  removeCuratorSocial,
  setArtistSocial,
  removeArtistSocial,
};
