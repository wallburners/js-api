CREATE DATABASE wallburners;

USE wallburners;

CREATE TABLE artist (
    id INT UNSIGNED NOT NULL PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    eth_addr BINARY(20),
    description JSON NOT NULL COMMENT 'Markdown (one per language)'
       CHECK( JSON_VALID(description) ),
    social_json JSON COMMENT 'Hashmap of social medias'
       CHECK( social_json IS NULL OR JSON_VALID(social_json) ),
    created DATETIME DEFAULT CURRENT_TIMESTAMP() );

CREATE TABLE artist_tag (
    tag VARCHAR(128) NOT NULL,
    artist_id INT UNSIGNED NOT NULL REFERENCES artist (id),
    created DATETIME DEFAULT CURRENT_TIMESTAMP(),
    PRIMARY KEY (tag, artist_id));

CREATE TABLE curator (
    id INT UNSIGNED NOT NULL PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    description JSON NOT NULL COMMENT 'Markdown (one per language)'
       CHECK( JSON_VALID(description) ),
    social_json JSON COMMENT 'Hashmap of social medias',
       CHECK( social_json IS NULL OR JSON_VALID(social_json) ),
    created DATETIME DEFAULT CURRENT_TIMESTAMP() );

CREATE TABLE curator_tag (
    tag VARCHAR(128) NOT NULL,
    curator_id INT UNSIGNED NOT NULL REFERENCES curator (id),
    created DATETIME DEFAULT CURRENT_TIMESTAMP(),
    PRIMARY KEY (tag, curator_id));

CREATE TABLE collector (
    id INT UNSIGNED NOT NULL PRIMARY KEY COMMENT 'Collectors are our users',
    eth_addr BINARY(20) NOT NULL COMMENT 'Wallet is mandatory',
    name VARCHAR(128) NOT NULL,
    email VARCHAR(320) NOT NULL,
    email_valid BOOLEAN NOT NULL DEFAULT FALSE,
    language CHAR(2) NOT NULL DEFAULT 'en' COMMENT 'For email communication',
    description JSON NOT NULL COMMENT 'Markdown (one per language)'
       CHECK( JSON_VALID(description) ),
    social_json JSON COMMENT 'Hashmap of social medias',
       CHECK( social_json IS NULL OR JSON_VALID(social_json) ),
    created DATETIME DEFAULT CURRENT_TIMESTAMP() );

CREATE UNIQUE INDEX collector_eth_addr ON collector (eth_addr);

CREATE TABLE collector_tag (
    tag VARCHAR(128) NOT NULL,
    collector_id INT UNSIGNED NOT NULL REFERENCES collector (id),
    created DATETIME DEFAULT CURRENT_TIMESTAMP(),
    PRIMARY KEY (tag, collector_id));

CREATE TABLE artwork (
    id INT UNSIGNED NOT NULL PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    description JSON NOT NULL COMMENT 'Markdown (one per language)'
       CHECK( JSON_VALID(description) ),
    latitude INT COMMENT 'Deg*10000000',
    longitude INT COMMENT 'Deg*10000000',
    -- Disable changes on update. See MariaDB doc on timestamp
    birth DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP(),
    drop_date DATETIME NULL,
    curator_id INT UNSIGNED REFERENCES curator (id),
    created DATETIME DEFAULT CURRENT_TIMESTAMP());

CREATE TABLE artwork_tag (
    tag VARCHAR(128) NOT NULL,
    artwork_id INT UNSIGNED NOT NULL REFERENCES artwork (id),
    created DATETIME DEFAULT CURRENT_TIMESTAMP(),
    PRIMARY KEY (tag, artwork_id));

CREATE TABLE artwork_like (
    liker_id INT UNSIGNED NOT NULL REFERENCES collector (id),
    artwork_id INT UNSIGNED NOT NULL REFERENCES artwork (id),
    created DATETIME DEFAULT CURRENT_TIMESTAMP(),
    PRIMARY KEY (liker_id, artwork_id));

CREATE TABLE creator (
    artwork_id INT UNSIGNED NOT NULL REFERENCES artwork (id),
    artist_id INT UNSIGNED NOT NULL REFERENCES artist (id),
    PRIMARY KEY (artist_id, artwork_id));

CREATE TABLE artwork_stats (
    artwork_id INT UNSIGNED NOT NULL REFERENCES artwork (id),
    day DATE NOT NULL COMMENT 'UTC day',
    views INT UNSIGNED NOT NULL,
    PRIMARY KEY (artwork_id, day));

CREATE TABLE charity (
    id INT UNSIGNED NOT NULL PRIMARY KEY,
    name VARCHAR(128) NOT NULL);

CREATE TABLE edition (
    id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    artwork_id INT UNSIGNED NOT NULL REFERENCES artwork (id),
    description JSON NOT NULL COMMENT 'Markdown (one per language)'
       CHECK( JSON_VALID(description) ),
    charity_id INT UNSIGNED REFERENCES charity (id),
    charity_pct TINYINT UNSIGNED,
    created DATETIME DEFAULT CURRENT_TIMESTAMP());

CREATE TABLE burn (
    nft_id BINARY(32) UNIQUE KEY COMMENT 'ID from ETH',
    edition_id BIGINT UNSIGNED NOT NULL REFERENCES edition (id),
    rank INT UNSIGNED NOT NULL COMMENT 'Rank in edition, starting at 1',
    wei_price VARCHAR(78) COMMENT 'This is uint256 in solidity',
    owner_id INT UNSIGNED NULL REFERENCES collector(id),
    encryption_status ENUM('in-progress', 'pending'),
    public_key BINARY(65) COMMENT 'secp256k1 public key',
    iv BINARY(16),
    device_name VARCHAR(255),
    old_public_key BINARY(65) COMMENT 'secp256k1 public key',
    old_iv BINARY(16),
    show_owner BOOLEAN NOT NULL DEFAULT TRUE,
    created DATETIME DEFAULT CURRENT_TIMESTAMP(),
    -- Do not move higher or it gets updated by MariaDB
    putonsale_date DATETIME NULL,
    PRIMARY KEY (edition_id, rank));

CREATE TABLE asset (
    edition_id BIGINT UNSIGNED NOT NULL REFERENCES edition(id),
    rank INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Rank only for certificate',
    type ENUM('default-img', 'img', 'video', 'certificate'),
    name VARCHAR(128) NOT NULL COMMENT 'Unique in edition, eg : makingof.mp4',
    mime VARCHAR(128) NOT NULL,
    -- This is not permitted but I would love to have this IF rank<>0:
    -- FOREIGN KEY (edition_id, rank) REFERENCES burn (edition_id, rank),
    PRIMARY KEY (edition_id, rank, name));

CREATE TABLE burn_purchase (
    transaction_hash BINARY(32) PRIMARY KEY,
    nft_id BINARY(32) NOT NULL REFERENCES burn(nft_id),
    seller_id INT UNSIGNED NULL COMMENT 'NULL on sales by Wallburners' REFERENCES collector(id),
    invoice_id INT UNSIGNED UNIQUE KEY,
    buyer_eth_addr BINARY(20) NOT NULL,
    transaction_date DATETIME DEFAULT CURRENT_TIMESTAMP(),
    wei_price VARCHAR(78) COMMENT 'This is uint256 in solidity',
    eur_cent_price BIGINT UNSIGNED COMMENT 'cents of euros : 233 is 2.33 EUR');

CREATE TABLE signed_copy (
    tx_hash BINARY(32) NOT NULL PRIMARY KEY,
    nft_id BINARY(32) NOT NULL REFERENCES burn (nft_id),
    collector_id INT UNSIGNED NOT NULL REFERENCES collector (id),
    full_name VARCHAR(320) NOT NULL,
    street1 VARCHAR(200) NOT NULL,
    street2 VARCHAR(200),
    postal_code VARCHAR(10) NOT NULL,
    city VARCHAR(200) NOT NULL,
    country CHAR(2) NOT NULL,
    height SMALLINT UNSIGNED NOT NULL,
    width SMALLINT UNSIGNED NOT NULL,
    order_comment VARCHAR(1000),
    processing_comment VARCHAR(1000),
    status ENUM('accepted','in-progress', 'rejected', 'shipped', 'delivered'),
    created DATETIME DEFAULT CURRENT_TIMESTAMP());

CREATE TABLE tag (
    tag VARCHAR(128) NOT NULL PRIMARY KEY
      COMMENT 'Optional display info for a tag (to build collections)',
    name VARCHAR(128) NOT NULL,
    url VARCHAR(2048),
    description JSON NOT NULL COMMENT 'Markdown (one per language)'
       CHECK( JSON_VALID(description) ),
    drop_date DATETIME NULL,
    created DATETIME DEFAULT CURRENT_TIMESTAMP() );

CREATE TABLE prospect (
    artwork_id INT UNSIGNED NULL REFERENCES artwork (id),
    tag VARCHAR(128) NULL REFERENCES tag (tag),
    email VARCHAR(320) NOT NULL,
    created DATETIME DEFAULT CURRENT_TIMESTAMP())
  COMMENT 'Email expressed interest before the drop date of artwork/tag.';
