-- Should be empty.
SELECT collector.id, collector.email, collector.dns, artwork.name, contract.dns
FROM collector, burn, edition, artwork, contract
WHERE collector.id=burn.owner_id
AND burn.edition_id=edition.id
AND edition.artwork_id=artwork.id
AND artwork.contract_id=contract.id
AND contract.dns != collector.dns;
