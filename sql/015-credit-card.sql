ALTER TABLE burn_purchase ADD COLUMN payment_scope VARCHAR(30)
  NOT NULL DEFAULT 'ethereum';
ALTER TABLE burn_purchase DROP PRIMARY KEY;
ALTER TABLE burn_purchase ADD PRIMARY KEY (payment_scope, transaction_hash);
-- Default value was only temporary
ALTER TABLE burn_purchase MODIFY COLUMN payment_scope VARCHAR(30) NOT NULL;
ALTER TABLE burn_purchase ADD COLUMN currency CHAR(3) NOT NULL DEFAULT 'ETH';
ALTER TABLE burn_purchase MODIFY COLUMN currency CHAR(3) NOT NULL;
ALTER TABLE burn_purchase ADD COLUMN currency_multiplier TINYINT(3) NOT NULL
  DEFAULT 18; -- One ETH is 1E18 WEI
ALTER TABLE burn_purchase MODIFY COLUMN currency_multiplier TINYINT(3) NOT NULL;
ALTER TABLE burn_purchase ADD COLUMN price VARCHAR(78)
  COMMENT 'This is uint256';
UPDATE burn_purchase SET price=wei_price;
ALTER TABLE burn_purchase MODIFY COLUMN price VARCHAR(78) NOT NULL;
ALTER TABLE burn_purchase ADD COLUMN edition_id BIGINT UNSIGNED;
ALTER TABLE burn_purchase ADD COLUMN rank INT UNSIGNED;
UPDATE burn_purchase
SET edition_id=( SELECT edition_id FROM burn
                 WHERE burn.nft_id=burn_purchase.nft_id
                 AND burn.contract_id=burn_purchase.contract_id )
WHERE edition_id IS NULL;
UPDATE burn_purchase SET rank=( SELECT edition_id FROM burn
                                WHERE burn.nft_id=burn_purchase.nft_id
                                AND burn.contract_id=burn_purchase.contract_id )
WHERE rank IS NULL;
ALTER TABLE burn_purchase ADD FOREIGN KEY (edition_id, rank)
  REFERENCES burn (edition_id, rank);
ALTER TABLE burn_purchase ADD CONSTRAINT `nft_or_edition_rank`
  CHECK (
    nft_id IS NOT NULL
    OR (edition_id IS NOT NULL AND rank IS NOT NULL)
  );
ALTER TABLE burn_purchase MODIFY COLUMN nft_id BINARY(32) NULL;
ALTER TABLE burn_purchase MODIFY COLUMN contract_id INTEGER UNSIGNED NULL;
ALTER TABLE burn_purchase ADD CONSTRAINT `nft_and_contract_null_together`
  CHECK (
    (nft_id IS NULL AND contract_id IS NULL)
    OR (nft_id IS NOT NULL AND contract_id IS NOT NULL)
  );
ALTER TABLE pending_burn DROP CONSTRAINT `CONSTRAINT_1`;
ALTER TABLE pending_burn DROP CONSTRAINT `CONSTRAINT_2`;
ALTER TABLE pending_burn DROP CONSTRAINT `CONSTRAINT_3`;
ALTER TABLE pending_burn ADD CONSTRAINT `artwork_id_and_rank_null_together`
  CHECK (
    (`artwork_id` IS NULL AND `artwork_rank` IS NULL)
    OR
    (`artwork_id` IS NOT NULL AND `artwork_rank` IS NOT NULL)
  );
ALTER TABLE pending_burn ADD CONSTRAINT `contract_id_and_nft_null_together`
  CHECK (
    (`contract_id` IS NULL AND `nft_id` IS NULL)
    OR
    (`contract_id` IS NOT NULL AND `nft_id` IS NOT NULL)
  );
ALTER TABLE burn_purchase ADD COLUMN buyer_id INT UNSIGNED
  REFERENCES collector (id);
UPDATE burn_purchase
SET buyer_id = ( SELECT collector.id FROM collector, contract
                 WHERE collector.eth_addr=burn_purchase.buyer_eth_addr
                 AND collector.dns = contract.dns
                 AND burn_purchase.contract_id=contract.id );
ALTER TABLE burn_purchase MODIFY COLUMN buyer_id INT UNSIGNED NOT NULL;
ALTER TABLE burn_purchase DROP COLUMN buyer_eth_addr;
ALTER TABLE collector ADD COLUMN password VARCHAR(60)
  COMMENT 'bcrypt hashed password';
ALTER TABLE collector MODIFY COLUMN eth_addr BINARY(20) NULL;
ALTER TABLE collector ADD CONSTRAINT `email_and_ethaddr_not_null_together`
  CHECK (email IS NOT NULL OR eth_addr IS NOT NULL);
ALTER TABLE collector ADD CONSTRAINT `unique_email` UNIQUE (dns, email);
ALTER TABLE collector ADD CONSTRAINT `unique_eth_addr` UNIQUE (dns, eth_addr);
