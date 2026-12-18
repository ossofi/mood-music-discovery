# syntax=docker/dockerfile:1.7
# Back-end image: NestJS API (Node 22, alpine). Build context = repository root
# (the image also carries the SQL migrations from /database so a fresh hosted DB can be set up).
#   docker build -f backend/Dockerfile -t mood-swing/backend:1.0.0 .
ARG NODE_VERSION=22

# ---------- stage 1: all dependencies + TypeScript build ----------
FROM node:${NODE_VERSION}-alpine AS build
WORKDIR /src
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY backend/tsconfig.json backend/tsconfig.build.json ./
COPY backend/src ./src
RUN npm run build

# ---------- stage 2: production dependencies only ----------
FROM node:${NODE_VERSION}-alpine AS prod-deps
WORKDIR /src
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

# ---------- stage 3: runtime ----------
FROM node:${NODE_VERSION}-alpine AS runtime
LABEL org.opencontainers.image.title="mood-swing-backend" \
      org.opencontainers.image.description="REST API of the Mood Swing music discovery app" \
      org.opencontainers.image.source="https://github.com/ossofi/mood-music-discovery" \
      org.opencontainers.image.version="1.0.0"

# Security: install the OS package fixes published since the base image was built, and drop npm
# (the runtime only needs `node`; npm and its dependencies are build tools with their own CVEs).
RUN apk upgrade --no-cache \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg
ENV NODE_ENV=production \
    PORT=3000 \
    MIGRATIONS_DIR=/app/migrations
WORKDIR /app
COPY --from=prod-deps --chown=node:node /src/node_modules ./node_modules
COPY --from=build     --chown=node:node /src/dist ./dist
COPY --chown=node:node backend/package.json ./package.json
COPY --chown=node:node database/0[0-9][0-9]_*.sql ./migrations/
# 006_tests.sql is a psql script (not a migration) and is skipped by the migration runner

USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -q --spider "http://127.0.0.1:${PORT}/api/v1/health" || exit 1
# exec form: node is PID 1 and receives SIGTERM (graceful shutdown is enabled in main.ts)
CMD ["node", "dist/main.js"]
