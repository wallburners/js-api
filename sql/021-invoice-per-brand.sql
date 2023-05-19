CREATE TABLE invoicer (
  id INT UNSIGNED NOT NULL PRIMARY KEY,
  res_folder VARCHAR(32) NOT NULL COMMENT 'Wherer to find invoice tenplate'
);
INSERT INTO invoicer (id, res_folder) VALUES (1, 'wallburners.art');
INSERT INTO invoicer (id, res_folder) VALUES (2, 'moonspace.io');
ALTER TABLE contract ADD COLUMN invoicer_id INT UNSIGNED
    REFERENCES invoicer (id);
UPDATE contract SET invoicer_id=1;
UPDATE contract SET invoicer_id=2 WHERE dns LIKE '%moonspace.io';
ALTER TABLE contract MODIFY COLUMN invoicer_id INT UNSIGNED NOT NULL;
ALTER TABLE burn_purchase ADD COLUMN invoicer_id INT UNSIGNED
    REFERENCES invoicer (id);
UPDATE burn_purchase SET invoicer_id=1;
/* Unicity is now per invoicer+invoice */
ALTER TABLE burn_purchase DROP CONSTRAINT invoice_id;
ALTER TABLE burn_purchase ADD CONSTRAINT UNIQUE (invoicer_id, invoice_id);
