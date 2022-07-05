-- Should be empty.
SELECT artist.name, artist.dns, artwork.name, contract.dns
FROM artist, creator, artwork, contract
WHERE artist.id=creator.artist_id
AND creator.artwork_id=artwork.id
AND artwork.contract_id=contract.id
AND contract.dns != artist.dns;
