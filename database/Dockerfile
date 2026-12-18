# syntax=docker/dockerfile:1.7
# Database image: official PostgreSQL 16 (alpine) + the project migrations.
# On the FIRST start with an empty volume the script docker/10-migrate.sh applies 001..004
# (and 005 demo data only when LOAD_DEMO_DATA=true). Passwords come from environment variables.
#   docker build -t mood-swing/db:1.0.0 ./database

ARG POSTGRES_VERSION=16
FROM postgres:${POSTGRES_VERSION}-alpine
LABEL org.opencontainers.image.title="mood-swing-db" \
      org.opencontainers.image.description="PostgreSQL 16 with the Mood Swing schema" \
      org.opencontainers.image.version="1.0.0"

# Security: base images are rebuilt rarely, so install the OS package fixes published since then.
USER root
RUN apk upgrade --no-cache

# Migrations change rarely; the init script is the last, smallest layer.
COPY --chown=postgres:postgres 0[0-9][0-9]_*.sql /opt/musicmood/migrations/
COPY --chown=postgres:postgres docker/10-migrate.sh /docker-entrypoint-initdb.d/10-migrate.sh

ENV POSTGRES_DB=musicmood \
    LOAD_DEMO_DATA=false

# Official image supports running as the postgres user from the start (no root process).
USER postgres
EXPOSE 5432
VOLUME ["/var/lib/postgresql/data"]
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=5 \
  CMD pg_isready -h 127.0.0.1 -U "${POSTGRES_USER:-postgres}" -d "${POSTGRES_DB}" || exit 1
