CREATE INDEX contract_dns ON contract (dns);
ALTER TABLE artist
    ADD COLUMN dns VARCHAR(32) NOT NULL DEFAULT 'wallburners.art'
        REFERENCES contract (dns);
ALTER TABLE collector ADD CONSTRAINT FOREIGN KEY (dns)
    REFERENCES contract (dns);
ALTER TABLE curator
    ADD COLUMN dns VARCHAR(32) NOT NULL DEFAULT 'wallburners.art'
        REFERENCES contract (dns);
ALTER TABLE tag
    ADD COLUMN dns VARCHAR(32) NOT NULL DEFAULT 'wallburners.art'
        REFERENCES contract (dns);
