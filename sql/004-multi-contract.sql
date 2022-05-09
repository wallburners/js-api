CREATE TABLE contract (
    id INT UNSIGNED NOT NULL PRIMARY KEY,
    contract_addr BINARY(20),
    name VARCHAR(32) NOT NULL COMMENT 'Name and domain in smart contract',
    dns VARCHAR(32) NOT NULL COMMENT 'For building URLs',
    secondary_sales_addr BINARY(20)
);
CREATE UNIQUE INDEX contract_name ON contract (name);

INSERT INTO contract (id, contract_addr, name, dns, secondary_sales_addr)
VALUES(1, 0xdeadbeef, 'Wallburners', 'wallburners.art', '0xbeefdead');

ALTER TABLE artwork
    ADD COLUMN contract_id INT UNSIGNED NOT NULL DEFAULT 1
    REFERENCES contract (id);

ALTER TABLE collector
    ADD COLUMN dns VARCHAR(32) NOT NULL DEFAULT 'wallburners.art'
    COMMENT 'DNS where user was created';
DROP INDEX collector_eth_addr ON collector;
CREATE UNIQUE INDEX collector_eth_addr_dns ON collector (eth_addr, dns);
