'use strict';

const sql = require('../utils/db');
const NotFoundError = require('../utils/NotFoundError');

const BurnInfo = function(burnRow, artistArr) {
  this.id = burnRow.artwork_id;
  this.name = burnRow.artwork_name;
  this.lat = burnRow.latitude / 10000000;
  this.long = burnRow.longitude / 10000000;
  this.description = burnRow.artwork_description;
  this.artists = [];
  let prevArtistId = -1;
  let artist;
  for (const row of artistArr) {
    if (row.artist_id != prevArtistId) {
      prevArtistId = row.artist_id;
      artist = {id: row.artist_id, name: row.name, tags: []};
      this.artists.push(artist);
    }
    if (row.tag) {
      artist.tags.push(row.tag);
    }
  }
  const burn = {};
  burn.id = '0x' + burnRow.nft_id.toString('hex');
  if (burnRow.wei_price) {
    if (burnRow.transaction_id) {
      burn.status = 'sale-in-progress';
    } else {
      burn.status = 'for-sale';
      burn.price = burnRow.wei_price;
    }
  } else {
    burn.status = 'not-for-sale';
  }
  burn.rank = burnRow.rank + '/' + burnRow.tot;
  const edition = {};
  edition.techdetails = burnRow.edition_description;
  edition.total = burnRow.tot;
  edition.burns = [burn];
  this.editions = [edition];
};

module.exports.getBurnInfo = async function getBurnInfo(burnId) {
  // nft_id is binary. parameters on query don't work with this.
  const queryBurn = 'SELECT nft_id, rank, wei_price, ' +
        ' transaction_id, encryption_status, edition_id, artwork_id, ' +
        ' artwork.description artwork_description, visible, ' +
        ' artwork.name artwork_name, ' +
        ' edition.description edition_description, latitude, longitude, ' +
        ' birth, ' +
        ' (SELECT count(*) FROM burn b1 WHERE b1.edition_id=edition_id) tot ' +
        ' FROM burn, edition, artwork ' +
        ' WHERE burn.edition_id=edition.id ' +
        ' AND edition.artwork_id = artwork.id ' +
        ' AND nft_id = ' + burnId;
  const queryArtist = 'SELECT creator.artist_id, artist.name, tag ' +
        ' FROM burn, edition, artwork, creator, artist ' +
        ' LEFT OUTER JOIN artist_tag ' +
        '      ON artist.id = artist_tag.artist_id ' +
        ' WHERE burn.edition_id=edition.id ' +
        ' AND edition.artwork_id = artwork.id ' +
        ' AND creator.artwork_id = artwork.id ' +
        ' AND creator.artist_id = artist.id ' +
        ' AND nft_id = ' + burnId +
        ' ORDER BY artist_id ';
  try {
    const burnP = sql.query(queryBurn);
    const artistP = sql.query(queryArtist);
    // fields intentionally ignored
    const [[burnRow], [artists]] = await Promise.all([burnP, artistP]);
    if (burnRow.length) {
      const b = new BurnInfo(burnRow[0], artists);
      return b;
    } else {
      throw new NotFoundError('Burn not found');
    }
  } catch (err) {
    throw err;
  }
};
