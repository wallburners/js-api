'use strict';

/**
 * @params {string} mainTable (artist, artwork, collector, gallery)
 * @return {string} SQL snippet to retrieve tags for this entity as a
 *                  JSON array.
 */
function tagFor(mainTable) {
  return 'JSON_QUERY(IFNULL( ' +
      '      (SELECT JSON_ARRAYAGG(tag) ' +
      '       FROM ' + mainTable + '_tag ' +
      '       WHERE ' + mainTable + '_id=' + mainTable + '.id ), ' +
      '     JSON_ARRAY()), "$")';
}

/**
 * @params {string} mainTable (artist, collector, gallery)
 * @return {string} SQL snippet to retrieve an array of JSON objectsn
 *                  each representing an entity and including an array
 *                  of the associated tags. It does not include the
 *                  JOIN needed to limit info.
 */
function entityWithTag(mainTable) {
  return 'SELECT JSON_ARRAYAGG(JSON_OBJECT("id", ' +
      '          ' + mainTable + '_id, "name", ' + mainTable + '.name, ' +
       '         "tags", ( ' + tagFor(mainTable) + ' ))) ' +
      ' FROM  ' + mainTable;
}
module.exports.artist = entityWithTag('artist') +
      ' , creator ' +
      ' WHERE creator.artist_id = artist.id ' +
      ' AND creator.artwork_id = artwork.id ';
module.exports.collectorForBurn = entityWithTag('collector') +
      ' WHERE burn.collector_id = collector.id ';
module.exports.collectorsForArtwork = entityWithTag('collector') +
      ' , edition, burn ' +
      ' WHERE burn.collector_id = collector.id ' +
      ' AND edition.id = burn.edition_id ' +
      ' AND artwork.id = edition.artwork_id ';
module.exports.tagsForCollector = '( ' + tagFor('collector') + ' ) tags ';
