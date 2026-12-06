-- =====================================================================
-- 008_wikipedia_source.sql | Catalogue importer support
-- Artist facts imported from Wikipedia need their own data source (shown to the user with a link).
-- Idempotent: safe to run on a database that already has it.
-- =====================================================================
BEGIN;

INSERT INTO data_source(name, kind, base_url)
VALUES ('Wikipedia', 'facts', 'https://en.wikipedia.org')
ON CONFLICT (name) DO NOTHING;

INSERT INTO schema_migration(version, description) VALUES ('008', 'Wikipedia as a facts source (catalogue importer)')
ON CONFLICT (version) DO NOTHING;
COMMIT;
