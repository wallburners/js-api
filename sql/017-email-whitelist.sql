ALTER TABLE whitelist_member DROP PRIMARY KEY;
ALTER TABLE whitelist_member MODIFY COLUMN eth_addr BINARY(20) DEFAULT 0x0;
ALTER TABLE whitelist_member ADD COLUMN
  email VARCHAR(320) NOT NULL DEFAULT 'nomail';
ALTER TABLE whitelist_member ADD CONSTRAINT `wallet_or_email`
  CHECK (eth_addr <> 0x0 OR email <> 'nomail');
ALTER TABLE whitelist_member ADD PRIMARY KEY (whitelist_id, eth_addr, email);
