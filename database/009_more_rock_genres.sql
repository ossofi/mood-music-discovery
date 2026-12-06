-- =====================================================================
-- 009_more_rock_genres.sql | Subgenres of rock for the imported catalogue
-- Idempotent: safe to run more than once.
-- =====================================================================
BEGIN;

INSERT INTO genre(code, name) VALUES
 ('punk','Punk'), ('post-punk','Post-punk'), ('new-wave','New wave'), ('goth','Goth'),
 ('grunge','Grunge'), ('alternative','Alternative'), ('psychedelic','Psychedelic')
ON CONFLICT (code) DO NOTHING;

INSERT INTO genre_relation(parent_genre_id, child_genre_id, relation_type, source_id)
SELECT p.genre_id, c.genre_id, x.rel, (SELECT source_id FROM data_source WHERE name = 'Manual curation')
FROM (VALUES ('rock','punk','subgenre_of'), ('punk','post-punk','subgenre_of'),
             ('post-punk','new-wave','related_to'), ('post-punk','goth','subgenre_of'),
             ('rock','grunge','subgenre_of'), ('rock','alternative','subgenre_of'),
             ('rock','psychedelic','subgenre_of'), ('punk','grunge','related_to'),
             ('metal','goth','related_to')) AS x(parent, child, rel)
JOIN genre p ON p.code = x.parent JOIN genre c ON c.code = x.child
ON CONFLICT DO NOTHING;

INSERT INTO schema_migration(version, description) VALUES ('009', 'more rock subgenres (punk, post-punk, new wave, goth, grunge, alternative, psychedelic)')
ON CONFLICT (version) DO NOTHING;
COMMIT;
