-- There should not be any burn (contract_id+nft_id) in pending and not
SELECT burn.contract_id, burn.nft_id FROM burn
WHERE EXISTS (SELECT nft_id FROM pending_burn
              WHERE pending_burn.contract_id=burn.contract_id
              AND pending_burn.nft_id=burn.nft_id);
