-- This would be a foreign key if foreign keys could reference 2 tables.
SELECT transaction_hash
FROM burn_purchase
WHERE NOT EXISTS ( SELECT contract_id, nft_id FROM burn
                   WHERE burn.contract_id = burn_purchase.contract_id
                   AND burn.nft_id = burn_purchase.nft_id )
AND NOT EXISTS ( SELECT contract_id, nft_id FROM pending_burn
                 WHERE pending_burn.contract_id = burn_purchase.contract_id
                 AND pending_burn.nft_id = burn_purchase.nft_id )
