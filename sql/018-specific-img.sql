ALTER TABLE burn ADD COLUMN specific_img BOOLEAN NOT NULL DEFAULT FALSE
  COMMENT 'Prevents the image from being regenerated/overwritten';
ALTER TABLE pending_burn ADD COLUMN specific_img BOOLEAN NOT NULL DEFAULT FALSE
  COMMENT 'Prevents the image from being regenerated/overwritten';
ALTER TABLE asset ADD COLUMN specific_preview BOOLEAN NOT NULL DEFAULT FALSE
  COMMENT 'Prevents the preview from being regenerated/overwritten';
