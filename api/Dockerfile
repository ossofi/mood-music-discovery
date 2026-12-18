# syntax=docker/dockerfile:1.7
# API mock image: Prism serves example responses taken from openapi.yaml.
# It stands in for the backend until the real API exists (same contract).
#   docker build -t mood-swing/api-mock:1.0.0 ./api

ARG NODE_VERSION=22
ARG PRISM_VERSION=5.14.2

# ---------- stage 1: install only Prism (not Redocly or other dev tooling) ----------
FROM node:${NODE_VERSION}-alpine AS build
ARG PRISM_VERSION
WORKDIR /opt/prism
RUN npm init -y >/dev/null \
 && npm install --omit=dev --no-audit --no-fund "@stoplight/prism-cli@${PRISM_VERSION}" \
 && npm cache clean --force

# ---------- stage 2: runtime ----------
FROM node:${NODE_VERSION}-alpine AS runtime
LABEL org.opencontainers.image.title="mood-swing-api-mock" \
      org.opencontainers.image.description="Prism mock server for the Mood Swing OpenAPI contract" \
      org.opencontainers.image.version="1.0.0"

# Security: install the OS package fixes published since the base image was built, and drop npm
# (the runtime only needs `node`; npm and its dependencies are build tools with their own CVEs).
RUN apk upgrade --no-cache \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg
ENV PORT=4010 \
    NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /opt/prism /opt/prism
COPY --chown=node:node openapi.yaml ./openapi.yaml

USER node
EXPOSE 4010
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q --spider "http://127.0.0.1:${PORT}/health" || exit 1
# `exec` makes Prism PID 1 of its own process tree so it receives SIGTERM from `docker stop`.
CMD ["sh", "-c", "exec /opt/prism/node_modules/.bin/prism mock openapi.yaml -h 0.0.0.0 -p ${PORT}"]
