-- Reveal whitelists are for reveal works only
SELECT whitelist.id, artwork_id
FROM whitelist, artwork
WHERE whitelist.artwork_id=artwork.id
AND whitelist.prereveal_wei_price IS NOT NULL
AND (artwork.prereveal_wei_price IS NULL OR artwork.reveal_date IS NULL)
