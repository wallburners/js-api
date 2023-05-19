-- Should be empty.
SELECT burn_purchase.payment_scope, HEX(transaction_hash)
FROM burn_purchase, artwork, edition, contract
WHERE burn_purchase.edition_id=edition.id
AND artwork.id=edition.artwork_id
AND contract.id=artwork.contract_id
AND contract.invoicer_id != burn_purchase.invoicer_id
AND invoice_id IS NOT NULL;
