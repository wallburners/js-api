SELECT * FROM collector WHERE EXISTS (
  SELECT eth_addr FROM pending_owner, edition, artwork, contract
  WHERE pending_owner.edition_id=edition.id
  AND edition.artwork_id=artwork.id
  AND artwork.contract_id=contract.id
  AND pending_owner.eth_addr=collector.eth_addr
  AND contract.dns=collector.dns
);
