-- Should be empty.
SELECT curator.name, curator.dns, artwork.name, contract.dns
FROM curator, artwork, contract
WHERE curator.id=artwork.curator_id
AND artwork.contract_id=contract.id
AND contract.dns != curator.dns;
