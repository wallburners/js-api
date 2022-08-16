CREATE TABLE pending_burn (
    contract_id INT(10) UNSIGNED NULL REFERENCES contract (id),
    nft_id BINARY(32),
    artwork_id INT UNSIGNED
        COMMENT 'NULL for simple ERC721 contracts, NOT NULL for unrevealed'
        REFERENCES artwork (id),
    artwork_rank INT UNSIGNED
        COMMENT 'Unrevealed burns get a rank used before the reveal',
    owner_id INT UNSIGNED NULL
        COMMENT 'If set, then owner_eth_addr must be: see constraints'
        REFERENCES collector(id),
    owner_eth_addr BINARY(20) NULL,
    show_owner BOOLEAN NOT NULL DEFAULT TRUE,
    created DATETIME DEFAULT CURRENT_TIMESTAMP(),
    -- Do not move higher or it gets updated by MariaDB
    sale_in_progress_since DATETIME NULL,
    PRIMARY KEY (contract_id, nft_id),
    UNIQUE KEY (artwork_id, artwork_rank),
    CONSTRAINT CHECK ( owner_id IS NULL OR owner_eth_addr IS NOT NULL ),
    CONSTRAINT CHECK ( (artwork_id IS NULL AND artwork_rank IS NULL)
                     OR (artwork_id IS NOT NULL AND artwork_rank IS NOT NULL) ),
    CONSTRAINT CHECK ( (contract_id IS NULL AND nft_id IS NULL)
                     OR (contract_id IS NOT NULL AND nft_id IS NOT NULL) )
);

ALTER TABLE artwork ADD COLUMN reveal_date DATETIME NULL;
ALTER TABLE artwork ADD COLUMN prereveal_wei_price VARCHAR(78) NULL
    COMMENT 'Any price set at burn level will be ignored before reveal_date';
ALTER TABLE artwork ADD CONSTRAINT CHECK
    ( (reveal_date IS NULL AND prereveal_wei_price IS NULL)
    OR (reveal_date IS NOT NULL AND prereveal_wei_price IS NOT NULL) );
ALTER TABLE whitelist ADD COLUMN prereveal_wei_price VARCHAR(78) NULL
    COMMENT 'Applies only if work is between drop and reveal dates. No whitelist_edition';
ALTER TABLE contract ADD COLUMN contract_type ENUM('ERC721','PNFT') NOT NULL
    DEFAULT 'PNFT';
ALTER TABLE contract MODIFY COLUMN contract_type ENUM('ERC721','PNFT') NOT NULL;
