-- =====================================================================
-- 010_lyrics_links.sql | Lyrics: licensed-provider links for every track + one public-domain excerpt
-- The app never stores full lyrics. It stores a link to a licensed provider (Genius) and,
-- only where the text is in the public domain, a short excerpt (<= 200 chars) with its source.
-- Idempotent: safe to run more than once.
-- =====================================================================
BEGIN;

INSERT INTO data_source(name, kind, base_url) VALUES
 ('Genius',             'lyrics', 'https://genius.com'),
 ('Public domain text', 'lyrics', 'https://en.wikipedia.org')
ON CONFLICT (name) DO NOTHING;

-- demo placeholders (example.org) are replaced by real provider links
DELETE FROM lyric_access WHERE url LIKE 'https://lyrics.example.org/%';

-- a link to the provider's search page for "artist title", percent-encoded
INSERT INTO lyric_access(track_id, source_id, url)
SELECT t.track_id, (SELECT source_id FROM data_source WHERE name = 'Genius'),
       'https://genius.com/search?q=' || enc.q
  FROM track t
  JOIN artist a ON a.artist_id = t.artist_id
 CROSS JOIN LATERAL (
        SELECT string_agg(
                 CASE WHEN s.c ~ '^[A-Za-z0-9]$' THEN s.c
                      ELSE regexp_replace(upper(encode(convert_to(s.c, 'UTF8'), 'hex')), '(..)', '%\1', 'g') END,
                 '' ORDER BY s.n) AS q
          FROM regexp_split_to_table(a.name || ' ' || t.title, '') WITH ORDINALITY AS s(c, n)) enc
 WHERE NOT EXISTS (SELECT 1 FROM lyric_access l WHERE l.track_id = t.track_id);

-- Curated public-domain track: "Wayfaring Stranger" is a traditional song from the 19th century,
-- so its words may be quoted. The player id is filled in by the Deezer backfill (IMPORT_PLAYERS_ONLY).
INSERT INTO artist(name, origin_country, formed_year)
SELECT 'Johnny Cash', 'US', NULL
 WHERE NOT EXISTS (SELECT 1 FROM artist WHERE lower(name) = 'johnny cash');

INSERT INTO artist_genre(artist_id, genre_id)
SELECT a.artist_id, g.genre_id FROM artist a JOIN genre g ON g.code = 'country'
 WHERE lower(a.name) = 'johnny cash'
ON CONFLICT DO NOTHING;

INSERT INTO track(artist_id, title, release_year)
SELECT a.artist_id, 'Wayfaring Stranger', NULL FROM artist a WHERE lower(a.name) = 'johnny cash'
ON CONFLICT ON CONSTRAINT ux_track_artist_title_year DO NOTHING;

INSERT INTO track_tag(track_id, tag_id, source_id, weight)
SELECT t.track_id, m.tag_id, (SELECT source_id FROM data_source WHERE name = 'Manual curation'), x.weight
  FROM track t JOIN artist a ON a.artist_id = t.artist_id AND lower(a.name) = 'johnny cash'
  JOIN (VALUES ('melancholic', 0.900), ('nostalgic', 0.800), ('calm', 0.600), ('dark', 0.400)) AS x(code, weight) ON true
  JOIN mood_tag m ON m.code = x.code
 WHERE t.title = 'Wayfaring Stranger'
ON CONFLICT DO NOTHING;

INSERT INTO track_fact(track_id, fact_type, fact_text, source_id, source_url)
SELECT t.track_id, 'history',
       'Wayfaring Stranger is an American folk and gospel song that is thought to date from the early 19th century. Its authorship is unknown, so the words are in the public domain.',
       (SELECT source_id FROM data_source WHERE name = 'Wikipedia'), 'https://en.wikipedia.org/wiki/Wayfaring_Stranger'
  FROM track t JOIN artist a ON a.artist_id = t.artist_id AND lower(a.name) = 'johnny cash'
 WHERE t.title = 'Wayfaring Stranger'
   AND NOT EXISTS (SELECT 1 FROM track_fact f WHERE f.track_id = t.track_id);

DELETE FROM lyric_access WHERE track_id IN
 (SELECT t.track_id FROM track t JOIN artist a ON a.artist_id = t.artist_id
   WHERE lower(a.name) = 'johnny cash' AND t.title = 'Wayfaring Stranger');
INSERT INTO lyric_access(track_id, source_id, url, excerpt)
SELECT t.track_id, (SELECT source_id FROM data_source WHERE name = 'Public domain text'),
       'https://en.wikipedia.org/wiki/Wayfaring_Stranger',
       E'I am a poor wayfaring stranger,\nWhile traveling through this world of woe;\nYet there''s no sickness, toil, nor danger\nIn that bright land to which I go.'
  FROM track t JOIN artist a ON a.artist_id = t.artist_id
 WHERE lower(a.name) = 'johnny cash' AND t.title = 'Wayfaring Stranger';

INSERT INTO schema_migration(version, description) VALUES ('010', 'lyrics links (Genius) for all tracks; public-domain excerpt for one track')
ON CONFLICT (version) DO NOTHING;
COMMIT;
