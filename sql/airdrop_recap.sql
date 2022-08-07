SELECT
  ( SELECT name FROM creator, artist
    WHERE artist.id=creator.artist_id
    AND creator.artwork_id=artwork.id) artist,
  artwork.name artwork, edition_id,
  count(*) nr_airdrop
FROM burn, edition, artwork
WHERE owner_id IS NOT NULL
AND NOT EXISTS ( SELECT transaction_hash
                FROM burn_purchase p, collector
                WHERE p.nft_id=burn.nft_id
                AND p.contract_id=burn.contract_id
                AND p.buyer_eth_addr=collector.eth_addr
                AND collector.id=burn.owner_id)
AND burn.edition_id=edition.id
AND edition.artwork_id=artwork.id
AND burn.created BETWEEN '2022-03-01' and '2022-04-01'
GROUP BY artist, artwork, edition_id;

SELECT
  ( SELECT name FROM creator, artist
    WHERE artist.id=creator.artist_id
    AND creator.artwork_id=artwork.id) artist,
  artwork.name artwork, burn.edition_id,
  count(*) nr_unclaimed_airdrop
FROM burn, edition, artwork, pending_owner
WHERE pending_owner.edition_id=burn.edition_id
AND pending_owner.rank=burn.rank
AND burn.edition_id=edition.id
AND edition.artwork_id=artwork.id
AND burn.created BETWEEN '2022-03-01' and '2022-04-01'
GROUP BY artist, artwork, burn.edition_id;
