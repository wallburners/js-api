/**
 * @params {string} mainTable (artist, artwork, collector, curator)
 * @return {string} SQL snippet to retrieve tags for this entity as a
 *                  JSON array.
 */
function tagFor(mainTable) {
  return `( SELECT JSON_ARRAYAGG(JSON_OBJECT('t', tag))
            FROM ${mainTable}_tag
            WHERE ${mainTable}_tag.${mainTable}_id=${mainTable}.id )`;
}

/**
 * @params {string} mainTable (artist, collector, curator)
 * @return {string} SQL snippet to retrieve an array of JSON objectsn
 *                  each representing an entity and including an array
 *                  of the associated tags. It does not include the
 *                  JOIN needed to limit info.
 */
function entityWithTag(mainTable, optionalField = '') {
  return `SELECT JSON_ARRAYAGG(JSON_OBJECT("id", ${mainTable}.id,
                                           "name", ${mainTable}.name,
                                           ${optionalField}
                                           "tags", ( ${tagFor(mainTable)} )))
          FROM ${mainTable}`;
}

function likeCount(userId) {
  if (userId === null || userId === undefined) {
    return `( SELECT count(*) FROM artwork_like
              WHERE artwork_like.artwork_id=artwork.id) like_count`;
  }
  if (typeof userId === 'number') {
    return `( SELECT count(*) FROM artwork_like
              WHERE artwork_like.artwork_id=artwork.id) like_count,
            ( SELECT count(*) FROM artwork_like
              WHERE artwork_like.artwork_id=artwork.id
              AND liker_id=${userId}) user_liked`;
  }
  throw new Error('Must provide number userId (even if nullish) for like');
}

function inWhitelist(userId) {
  if (userId === null || userId === undefined) {
    return '( 0 ) in_whitelist';
  }
  if (typeof userId === 'number') {
    return `( EXISTS ( SELECT whitelist_id
                       FROM whitelist, whitelist_member, collector
                       WHERE collector.id=${userId}
                       AND (
                         whitelist_member.eth_addr=collector.eth_addr
                         OR ( whitelist_member.email=collector.email
                              AND collector.email_valid=1 )
                       ) AND whitelist.id=whitelist_member.whitelist_id
                       AND NOW() BETWEEN start_date AND end_date
                       AND (ban_date IS NULL OR ban_date < NOW())
                       AND whitelist.artwork_id=artwork.id )
            ) in_whitelist`;
  }
  throw new Error('Must provide number userId (even if nullish) for WL');
}

const artistsSelect = entityWithTag(
  'artist',
  '"works_count", (SELECT COUNT(*) FROM creator c WHERE c.artist_id=artist.id),',
);
const artistsForArtwork = ` ${artistsSelect}, creator
      WHERE creator.artist_id = artist.id
      AND creator.artwork_id = artwork.id`;
const collectorBurnSelect = entityWithTag(
  'collector',
  '"showowner", burn.show_owner,',
);
const collectorForBurn = ` ${collectorBurnSelect}
      WHERE burn.owner_id = collector.id `;
const pendingOwnerForBurn = ` SELECT eth_addr FROM pending_owner
      WHERE burn.edition_id = pending_owner.edition_id
      AND burn.rank = pending_owner.rank `;
const curatorsForArtwork = ` ${entityWithTag('curator')}
      WHERE artwork.curator_id = curator.id `;
const collectorsForArtwork = `
        ${collectorBurnSelect}, edition, burn
        WHERE burn.owner_id = collector.id
        AND edition.id = burn.edition_id
        AND artwork.id = edition.artwork_id`;
const tagsForCollector = tagFor('collector');
const tagsForArtwork = tagFor('artwork');
const tagsForArtist = tagFor('artist');
const tagsForCurator = tagFor('curator');
const statsForArtwork = `SELECT
        JSON_ARRAYAGG(JSON_OBJECT("day", artwork_stats.day,
                                  "views", artwork_stats.views)
                      ORDER BY day DESC LIMIT 30)
      FROM artwork_stats
      WHERE artwork_stats.artwork_id=artwork.id`;
const exclPreviewForEdition = `SELECT
        JSON_ARRAYAGG(JSON_OBJECT("name", asset.name, "type", asset.type))
        FROM asset
        WHERE asset.edition_id=edition.id
        AND asset.rank = 0`;
const pendingBurnLeftForArtwork = `SELECT COUNT(*) FROM pending_burn
                                   WHERE pending_burn.artwork_id=artwork.id
                                   AND pending_burn.owner_eth_addr IS NULL
                                   AND pending_burn.owner_id IS NULL`;
const salesInfoForArtwork = `SELECT JSON_OBJECT(
      "min_price", MIN(LPAD(wei_price, 78, "0")),
      "max_price", MAX(LPAD(wei_price, 78, "0")),
      "min_eur_cent_price", MIN(eur_cent_price),
      "max_eur_cent_price", MAX(eur_cent_price),
      "total", COUNT(*),
      "left", SUM(IF(wei_price IS NOT NULL OR eur_cent_price IS NOT NULL, 1, 0)),
      "pending_burn_left", ( ${pendingBurnLeftForArtwork} )
    )
  FROM edition, burn
  WHERE edition.artwork_id = artwork.id
  AND burn.edition_id = edition.id`;
const shortArtworkFields = `artwork.id artwork_id, artwork.name artwork_name,
        latitude, longitude, birth, drop_date, reveal_date,
        prereveal_wei_price, prereveal_eur_cent_price, prereveal_show_base_info,
        ( SELECT dns FROM contract
          WHERE contract.id=artwork.contract_id ) dns,
        ( SELECT symbol FROM contract
          WHERE contract.id=artwork.contract_id ) symbol,
        ( SELECT COUNT(*) FROM edition
          WHERE edition.artwork_id=artwork.id ) edition_count,`;
const hasWhitelistForEdition = `( SELECT COUNT(*)
  FROM whitelist_edition, whitelist
  WHERE whitelist_edition.edition_id=edition.id
  AND whitelist.id=whitelist_edition.whitelist_id
  AND NOW() BETWEEN start_date AND end_date
  AND EXISTS ( SELECT whitelist_id FROM whitelist_member
               WHERE whitelist_member.whitelist_id=whitelist.id )
  AND EXISTS ( SELECT rank FROM burn
               WHERE burn.edition_id = whitelist_edition.edition_id
               AND burn.owner_id IS NULL ) ) > 0`;

function workEditionBurnFields(artworkTableName) {
  return `artwork_id, ${artworkTableName}.name artwork_name,
        latitude, longitude, birth, drop_date, reveal_date,
        prereveal_wei_price, prereveal_eur_cent_price,
        prereveal_description, prereveal_show_base_info,
        contract_addr, dns, symbol,
        ${artworkTableName}.description artwork_description,
        edition.id edition_id, edition.description edition_description,
        img_is_profile_pic,
        charity_pct, charity.name charity_name,
        nft_id, rank, wei_price, eur_cent_price, encryption_status,
        infinite_supply_wei_price, `;
}

export default {
  artistsForArtwork,
  collectorForBurn,
  pendingOwnerForBurn,
  collectorsForArtwork,
  curatorsForArtwork,
  salesInfoForArtwork,
  likeCount,
  inWhitelist,
  statsForArtwork,
  tagsForCollector,
  tagsForArtwork,
  tagsForArtist,
  tagsForCurator,
  exclPreviewForEdition,
  shortArtworkFields,
  workEditionBurnFields,
  pendingBurnLeftForArtwork,
  hasWhitelistForEdition,
};
