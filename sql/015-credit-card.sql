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
