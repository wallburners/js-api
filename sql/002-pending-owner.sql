CREATE TABLE pending_owner (
    edition_id BIGINT UNSIGNED NOT NULL,
    rank INT UNSIGNED NOT NULL,
    eth_addr BINARY(20) NOT NULL
        COMMENT 'Wallet number so that we can set owner_id on registration',
    PRIMARY KEY (edition_id, rank),
    FOREIGN KEY (edition_id, rank) REFERENCES burn(edition_id, rank));
CREATE INDEX pending_owner_idx ON pending_owner(eth_addr);
