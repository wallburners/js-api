-- Should be empty.
SELECT tag.tag, tag.dns, artwork.name, contract.dns
FROM tag, artwork_tag, artwork, contract
WHERE tag.tag=artwork_tag.tag
AND artwork_tag.artwork_id=artwork.id
AND artwork.contract_id=contract.id
AND contract.dns != tag.dns;
