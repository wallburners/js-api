CREATE TABLE whitelist (
    id INT UNSIGNED NOT NULL PRIMARY KEY,
    artwork_id INT UNSIGNED NOT NULL REFERENCES artwork(id),
    start_date DATETIME NOT NULL,
    end_date DATETIME NOT NULL COMMENT 'No open ended whitelist');

CREATE TABLE whitelist_edition (
    whitelist_id INT UNSIGNED NOT NULL REFERENCES whitelist(id),
    edition_id BIGINT UNSIGNED NOT NULL REFERENCES edition(id),
    wei_price VARCHAR(78) COMMENT 'Overrides burn price for duration of WL',
    PRIMARY KEY (whitelist_id, edition_id));

CREATE TABLE whitelist_member (
    whitelist_id INT UNSIGNED NOT NULL REFERENCES whitelist(id),
    eth_addr BINARY(20) NOT NULL
        COMMENT 'Wallet number so that we can add wallet before registration',
    created DATETIME DEFAULT CURRENT_TIMESTAMP(),
    -- Do not move higher or it gets updated by MariaDB
    ban_date DATETIME NULL
        COMMENT 'When your purchase token will expire',
    PRIMARY KEY (eth_addr, whitelist_id));
