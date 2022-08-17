ALTER TABLE artwork MODIFY COLUMN contract_id INT UNSIGNED NOT NULL;
ALTER TABLE signed_copy DROP FOREIGN KEY signed_copy_ibfk_1;
ALTER TABLE burn_purchase DROP FOREIGN KEY burn_purchase_ibfk_1;
ALTER TABLE burn DROP INDEX nft_id;
ALTER TABLE burn ADD COLUMN contract_id INT(10) UNSIGNED NULL
    REFERENCES contract (id);
UPDATE burn SET contract_id=1 WHERE nft_id IS NOT NULL;
ALTER TABLE burn ADD UNIQUE (contract_id, nft_id);
ALTER TABLE signed_copy ADD COLUMN contract_id INT(10) UNSIGNED NOT NULL
    DEFAULT 1 REFERENCES contract (id);
ALTER TABLE signed_copy ADD FOREIGN KEY (contract_id, nft_id)
    REFERENCES burn (contract_id, nft_id);
ALTER TABLE burn_purchase ADD COLUMN contract_id INT(10) UNSIGNED NOT NULL
    DEFAULT 1 REFERENCES contract (id);
ALTER TABLE signed_copy ADD FOREIGN KEY (contract_id, nft_id)
    REFERENCES burn (contract_id, nft_id);
