-- Should be empty.
SELECT tag.tag, tag.dns, artist.name, artist.dns
FROM tag, artist_tag, artist
WHERE tag.tag=artist_tag.tag
AND artist_tag.artist_id=artist.id
AND artist.dns != tag.dns;
