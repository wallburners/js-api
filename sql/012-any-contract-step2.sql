UPDATE burn SET contract_id=1 WHERE nft_id IS NOT NULL;
ALTER TABLE burn ADD CONSTRAINT contract_and_nft_null_together
  CHECK ( (nft_id IS NOT NULL AND contract_id IS NOT NULL)
        OR (nft_id IS NULL AND contract_id IS NULL) );
ALTER TABLE signed_copy MODIFY COLUMN contract_id INT(10) UNSIGNED NOT NULL;
ALTER TABLE burn_purchase MODIFY COLUMN contract_id INT(10) UNSIGNED NOT NULL;
