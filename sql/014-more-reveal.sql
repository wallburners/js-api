ALTER TABLE artwork ADD prereveal_description JSON NOT NULL DEFAULT '{}'
  COMMENT 'Markdown (one per language). Empty object if no reveal'
  CHECK( JSON_VALID(prereveal_description) );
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
ALTER TABLE artwork ADD img_info TINYINT UNSIGNED DEFAULT 0
  COMMENT 'Encodes existence and type of images from least to most significant:
           0 - revealed work in list is jpg (0) or gif (1)
           1 - unrevealed work in list is jpg (0) or gif (1)
           2 - work page image (revealed only) is jpg (0) or gif (1)
           3 - profile pic (for unrevealed) exists (1) or not (0)
           4 - profile pic (for unrevealed) is jpg (0) or gif (1)';
ALTER TABLE edition ADD img_info TINYINT UNSIGNED DEFAULT 0
  COMMENT 'Encodes existence and type of images from least to most significant:
           0 - edition in work page is jpg (0) or gif (1)
           1 - profile pic exists (1) or not (0)
           2 - profile pic is jpg (0) or gif (1)';
