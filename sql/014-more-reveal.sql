ALTER TABLE artwork ADD prereveal_description JSON NOT NULL DEFAULT '{}'
  COMMENT 'Markdown (one per language). Empty object if no reveal'
  CHECK( JSON_VALID(prereveal_description) );
ALTER TABLE artwork ADD prereveal_show_base_info TINYINT(1) NOT NULL DEFAULT 0
  COMMENT 'Is base info (name, loc, date) visible before reveal or not';
ALTER TABLE artwork DROP CONSTRAINT `CONSTRAINT_1`;
ALTER TABLE artwork ADD CONSTRAINT `reveal_not_null`
    CHECK (
      (
        reveal_date IS NULL AND prereveal_wei_price IS NULL
        AND prereveal_description = '{}'
      )
      OR (
        reveal_date IS NOT NULL AND prereveal_wei_price IS NOT NULL
        AND prereveal_description <> '{}'
      )
    );
ALTER TABLE edition ADD img_is_profile_pic TINYINT(1) NOT NULL DEFAULT 0
  COMMENT 'Image for edition was set (not built from main exclusive content).';
