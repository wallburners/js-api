SELECT whitelist.id, artwork_id
FROM whitelist
WHERE prereveal_wei_price IS NULL
AND NOT EXISTS ( SELECT * FROM whitelist_edition
                 WHERE whitelist_id=whitelist.id );
