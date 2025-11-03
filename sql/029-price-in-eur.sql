ALTER TABLE burn ADD COLUMN
    eur_cent_price BIGINT UNSIGNED COMMENT 'cents of euros : 233 is 2.33 EUR';
ALTER TABLE whitelist_edition ADD COLUMN
    eur_cent_price BIGINT UNSIGNED COMMENT 'cents of euros : 233 is 2.33 EUR';
ALTER TABLE artwork ADD COLUMN
    prereveal_eur_cent_price BIGINT UNSIGNED COMMENT 'cents of euros';
ALTER TABLE artwork DROP CONSTRAINT `reveal_not_null`;
ALTER TABLE artwork ADD CONSTRAINT `reveal_not_null`
    CHECK (
      (
        reveal_date IS NULL AND prereveal_wei_price IS NULL
        AND prereveal_eur_cent_price = '{}'
        AND prereveal_description = '{}'
      )
      OR (
        reveal_date IS NOT NULL
        AND prereveal_description <> '{}'
        AND (
          prereveal_wei_price IS NOT NULL
          OR prereveal_eur_cent_price IS NOT NULL
        )
      )
    );
ALTER TABLE whitelist ADD COLUMN
    prereveal_eur_cent_price BIGINT UNSIGNED COMMENT 'cents of euros';
ALTER TABLE edition ADD COLUMN
    infinite_supply_eur_cent_price BIGINT UNSIGNED COMMENT 'cents of euros';
