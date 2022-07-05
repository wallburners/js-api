SELECT * FROM asset
WHERE rank <> 0
AND NOT EXISTS ( SELECT edition_id FROM burn
                 WHERE burn.edition_id=asset.edition_id
                 AND burn.rank=asset.rank);
