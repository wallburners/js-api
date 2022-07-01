USE wallburners;
SET CHARSET utf8;

INSERT INTO artist (id, name, description)
VALUES (1, 'Banksy', '{"en":"**Banksy** is a pseudonymous England-based street artist, political activist, and film director whose real name and identity remain unconfirmed and the subject of speculation. Active since the 1990s, his satirical street art and subversive epigrams combine dark humour with graffiti executed in a distinctive stenciling technique."}');

INSERT INTO curator (id, name, description)
VALUES (1, 'Pest control', '{"en":"The only organisation allowed to cure **Banksy** work"}');
INSERT INTO curator (id, name, description)
VALUES (2, 'Women in street art', '{"en":"Promoting artwork of women in the street"}');

INSERT INTO artist_tag (tag, artist_id) VALUES ('england', 1);
INSERT INTO artist_tag (tag, artist_id) VALUES ('anonymous', 1);

INSERT INTO artwork (id, name, description, latitude, longitude, birth, curator_id, contract_id)
VALUES (1, 'Girl with Balloon', '{"en":"The original 2002 London stencil mural by the graffiti artist **Banksy**, depicting a young girl with her hand extended toward a red heart-shaped balloon carried away by the wind. This is the first of a series of painting located at Waterloo Bridge in London. It does no exist anymore.","fr":"L''original peint par **Banksy** en 2002"}', 515086000, 1169000, '2002-10-10', 1, 1);

INSERT INTO creator VALUES (1, 1);

INSERT INTO artwork_tag (tag, artwork_id) VALUES ('red', 1);
INSERT INTO artwork_tag (tag, artwork_id) VALUES ('balloon', 1);

INSERT INTO charity (id, name) VALUES (1, 'Samu social');

INSERT INTO edition (id, artwork_id, description, charity_id, charity_pct)
VALUES (1, 1, '{"en":"The picture was taken by the artist **Banksy** himself. The makingof was produced in 2021 especially for Wallburners."}', 1, 12);

INSERT INTO collector (id, eth_addr, name, description, email, social_json, dns)
VALUES (1, 0xF4e0C82E8EF18F6217d8589135fa4c671142dA61, 'Antoine',
        '{"en":"Highly-available, fault-tolerant low-latency technology exec", "fr":"Geek repenti mais *pas totalement*"}',
        'antoine@wallburners.art', '{"instagram":"ab_rtfm"}',
        'wallburners.art');

INSERT INTO burn (nft_id, edition_id, rank, wei_price, putonsale_date,
                  owner_id, device_name)
VALUES (0x0000000000000000000000000000000000000000000000000000000100000001,
	1, 1, 2000000000000, '1970-05-24', 1, 'Nokia 9110');
INSERT INTO burn_purchase (transaction_hash, nft_id, transaction_date,
                           buyer_eth_addr, wei_price, eur_cent_price,
                           invoice_id)
VALUES (0xdeadbeefcafe11111111122222222222223333333330deadbeefc0ffee15cafe,
        0x0000000000000000000000000000000000000000000000000000000100000001,
        '1970-05-24', 0xF4e0C82E8EF18F6217d8589135fa4c671142dA61,
        1000000000000, 233, 1);

INSERT INTO collector_tag (tag, collector_id) VALUES ('corsica', 1);
INSERT INTO collector_tag (tag, collector_id) VALUES ('founder', 1);
INSERT INTO collector_tag (tag, collector_id) VALUES ('geek', 1);
INSERT INTO asset (edition_id, type, rank, name, mime)
VALUES (1, 'certificate', 1, 'certificat-authent.pdf', 'application/pdf');

INSERT INTO asset (edition_id, type, name, mime)
VALUES (1, 'default-img', 'balloon.jpg', 'image/jpeg');
INSERT INTO asset (edition_id, type, name, mime)
VALUES (1, 'video', 'shred-balloon.mp4', 'video/mp4');

INSERT INTO artwork_like (liker_id, artwork_id) VALUES (1, 1);

INSERT INTO artwork_stats (artwork_id, day, views) VALUES (1, '2021-01-01', 3);
INSERT INTO artwork_stats (artwork_id, day, views) VALUES (1, '2020-12-31', 5);
INSERT INTO artwork_stats (artwork_id, day, views) VALUES (1, '2021-05-24', 66);

INSERT INTO artist (id, name, description)
VALUES (2, 'Lady K.', '{"fr":"Artiste de street art francaise."}');

INSERT INTO artist_tag (tag, artist_id) VALUES ('ladyK', 2);

INSERT INTO artwork (id, name, description, latitude, longitude, birth, curator_id, contract_id)
VALUES (2, 'LadyK on wall', '{"fr":"Première oeuvre, burnée par **Fede**"}', 495086000, 1169000, '2002-10-10', 2, 1);

INSERT INTO artwork_tag (tag, artwork_id) VALUES ('ladyK', 2);
INSERT INTO artwork_tag (tag, artwork_id) VALUES ('égérie', 2);

INSERT INTO creator VALUES (2, 2);

INSERT INTO edition (id, artwork_id, description)
VALUES (2, 2, '{"en":"A test edition.","fr":"Edition de test"}');
INSERT INTO asset (edition_id, type, name, mime)
VALUES (2, 'default-img', 'ladyk-v0-full.jpg', 'image/jpeg');
INSERT INTO asset (edition_id, type, name, mime)
VALUES (2, 'video', 'ladyk-peint.mp4', 'video/mp4');

INSERT INTO edition (id, artwork_id, description)
VALUES (3, 2,
	'{"en":"Another test edition.","fr":"Edition de test 2"}');
INSERT INTO asset (edition_id, type, name, mime)
VALUES (3, 'default-img', 'ladyk-assise.jpg', 'image/jpeg');
INSERT INTO asset (edition_id, type, name, mime)
VALUES (3, 'img', 'ladyk-arrow.jpg', 'image/jpeg');
INSERT INTO asset (edition_id, type, name, mime)
VALUES (3, 'img', 'before-ladyk-arrow.jpg', 'image/jpeg');

INSERT INTO burn (nft_id, edition_id, rank, owner_id)
VALUES (0x0000000000000000000000000000000000000000000000000000000300000001,
	3, 1, 1);
INSERT INTO burn (nft_id, edition_id, rank)
VALUES (0x0000000000000000000000000000000000000000000000000000000200000001,
	2, 1);
INSERT INTO asset (edition_id, type, rank, name, mime)
VALUES (2, 'certificate', 1, 'certificat-authent.pdf', 'application/pdf');
INSERT INTO tag (tag, name, url, description)
VALUES ('collection', 'La collection', 'https://lacollection.io/',
        '{"fr":"Les NFTs du British Museum", "en":"The queen''s collection"}');
INSERT INTO tag (tag, name, description, drop_date)
VALUES ('collectionwithdropdate', 'Coming soon',
        '{"fr":"Ca vient, 2 minutes !!!"}', '2222-01-01');
INSERT INTO tag (tag, name, description, drop_date)
VALUES ('collectionwithpastdrop', 'Coming soon',
        '{"fr":"C''etait il y a longtemps ca"}', '2021-02-28');

INSERT INTO artwork (id, name, description, latitude, longitude,
                     birth, drop_date, contract_id)
VALUES (3, 'WL artwork', '{"en":"WL artwork"}', 515086, 1169000,
        '2021-01-01', '2222-02-22', 1);
INSERT INTO artwork_tag (tag, artwork_id) VALUES ('wl', 3);
-- Edition 4 is used by tests.
INSERT INTO edition (id, artwork_id, description)
VALUES (5, 3, '{"en":"WL edition"}');
INSERT INTO whitelist (id, artwork_id, start_date, end_date)
VALUES (1, 3, '2022-01-01', '2222-02-22');
INSERT INTO whitelist_edition (whitelist_id, edition_id, wei_price)
VALUES (1, 5, '1500000000000');
INSERT INTO whitelist_member (whitelist_id, eth_addr)
VALUES (1, 0xF4E0C82E8EF18F6217D8589135FA4C671142DA61);

INSERT INTO admin (id, email) VALUES (0, 'antoine@wallburners.art');
