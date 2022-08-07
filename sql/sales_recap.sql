SELECT
  ( SELECT name FROM creator, artist
    WHERE artist.id=creator.artist_id
    AND creator.artwork_id=artwork.id) artist,
  artwork.name artwork, edition_id,
  count(*) nr_sales,
  sum(burn_purchase.wei_price)/1e18 eth
FROM burn_purchase, burn, edition, artwork
WHERE burn_purchase.nft_id=burn.nft_id
AND burn_purchase.contract_id=burn.contract_id
AND burn.edition_id=edition.id
AND edition.artwork_id=artwork.id
AND transaction_date BETWEEN '2022-03-01' and '2022-04-01'
GROUP BY artist, artwork, edition_id;
