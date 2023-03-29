ALTER TABLE contract ADD COLUMN signed_copy_addr BINARY(20);
UPDATE contract SET signed_copy_addr=secondary_sales_addr;
