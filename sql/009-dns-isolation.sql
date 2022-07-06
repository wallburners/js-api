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
ALTER TABLE prospect
    ADD COLUMN dns VARCHAR(32) NOT NULL DEFAULT 'wallburners.art'
        REFERENCES contract (dns);
ALTER TABLE prospect DROP FOREIGN KEY prospect_ibfk_2;
ALTER TABLE tag DROP PRIMARY KEY;
ALTER TABLE tag ADD PRIMARY KEY (tag, dns);
ALTER TABLE prospect ADD FOREIGN KEY (tag, dns)
    REFERENCES tag (tag, dns);
