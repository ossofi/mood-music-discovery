-- =====================================================================
-- 007_playlist_requested_limit.sql | Backend support
-- The API contract returns `requestedLimit` and derives `limitationNotice` from it,
-- so the number of tracks the user asked for must be stored with the playlist.
-- Existing rows and generate_playlist() keep working: the column has a default.
-- =====================================================================
BEGIN;

ALTER TABLE playlist
    ADD COLUMN requested_limit smallint NOT NULL DEFAULT 10
    CONSTRAINT ck_playlist_requested_limit CHECK (requested_limit BETWEEN 1 AND 50);

-- keyset pagination of "my playlists" (newest first) joins playlist -> session -> user
CREATE INDEX ix_quiz_session_user ON quiz_session(user_id, session_id);

INSERT INTO schema_migration(version, description) VALUES ('007', 'playlist.requested_limit for the REST API');
COMMIT;
