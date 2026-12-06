#!/bin/sh
# Runs once, when the data directory is empty. Executed by the postgres entrypoint
# (as the postgres user, through the local socket). Nothing secret is stored in the image.
set -eu

: "${BACKEND_DB_PASSWORD:?BACKEND_DB_PASSWORD is required}"
: "${REPORTING_DB_PASSWORD:?REPORTING_DB_PASSWORD is required}"

DIR=/opt/musicmood/migrations
run() { psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" "$@"; }

run -f "$DIR/001_schema.sql"
run -f "$DIR/002_logic.sql"
run -v backend_password="$BACKEND_DB_PASSWORD" \
    -v reporting_password="$REPORTING_DB_PASSWORD" -f "$DIR/003_roles.sql"
run -f "$DIR/004_reference_data.sql"
run -f "$DIR/007_playlist_requested_limit.sql"
run -f "$DIR/008_wikipedia_source.sql"
run -f "$DIR/009_more_rock_genres.sql"

if [ "${LOAD_DEMO_DATA:-false}" = "true" ]; then
  echo "LOAD_DEMO_DATA=true: loading demo data (development only)"
  run -f "$DIR/005_test_data.sql"
fi
run -f "$DIR/010_lyrics_links.sql"
