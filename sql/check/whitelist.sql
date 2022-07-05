--  Detects inconsistencies in WL (different artwork when going through
-- edition and edition_whitelist
SELECT * FROM whitelist_edition, whitelist, edition
WHERE whitelist_edition.whitelist_id=whitelist.id
AND edition.id=whitelist_edition.edition_id
AND edition.artwork_id <> whitelist.artwork_id;
