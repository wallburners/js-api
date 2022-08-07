-- Should be empty.
SELECT artwork.name, edition.id, burn.rank
FROM artwork, edition, burn
WHERE artwork.id=edition.artwork_id
AND burn.edition_id=edition.id
AND burn.contract_id IS NOT NULL
AND burn.contract_id != artwork.contract_id;
