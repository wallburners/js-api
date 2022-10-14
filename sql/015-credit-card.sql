ALTER TABLE burn_purchase ADD COLUMN payment_scope VARCHAR(30)
  NOT NULL DEFAULT 'ethereum';
ALTER TABLE burn_purchase DROP PRIMARY KEY;
ALTER TABLE burn_purchase ADD PRIMARY KEY (payment_scope, transaction_hash);
-- Default value was only temporary
ALTER TABLE burn_purchase MODIFY COLUMN payment_scope VARCHAR(30) NOT NULL;
