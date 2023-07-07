ALTER TABLE artwork ADD COLUMN max_mint_per_account
  INT UNSIGNED NOT NULL DEFAULT 0
  COMMENT 'Not to be used for real limiting as creating accounts bypasses it.';
ALTER TABLE edition ADD COLUMN max_mint_per_account
  INT UNSIGNED NOT NULL DEFAULT 0
  COMMENT 'Not to be used for real limiting as creating accounts bypasses it.';
