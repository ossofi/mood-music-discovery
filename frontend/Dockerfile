# syntax=docker/dockerfile:1.7
# Front-end image: React SPA built with Vite, served by unprivileged nginx.
# Build context is the REPOSITORY ROOT (the app imports design/tokens/themes.css):
#   docker build -f frontend/Dockerfile -t mood-swing/frontend:1.0.0 .

ARG NODE_VERSION=22
ARG NGINX_VERSION=1.28

# ---------- stage 1: build (compilers and node_modules stay here, not in the final image) ----------
FROM node:${NODE_VERSION}-alpine AS build
WORKDIR /app/frontend

# Layer order: least-changing first. A code change does not reinstall dependencies.
COPY frontend/package.json frontend/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

COPY design /app/design
COPY frontend/ ./

# Build-time settings (ENV, nothing hardcoded). VITE_* values are baked into the static bundle.
ARG VITE_API_MOCK=true
ARG VITE_API_BASE=/api/v1
ENV VITE_API_MOCK=${VITE_API_MOCK} \
    VITE_API_BASE=${VITE_API_BASE}
RUN npm run build

# ---------- stage 2: runtime (nginx only, no Node, runs as non-root user "nginx") ----------
FROM nginxinc/nginx-unprivileged:${NGINX_VERSION}-alpine AS runtime
LABEL org.opencontainers.image.title="mood-swing-frontend" \
      org.opencontainers.image.description="Mood Swing SPA served by nginx" \
      org.opencontainers.image.version="1.0.0"

# Security: base images are rebuilt rarely, so install the OS package fixes published since then.
USER root
# The base image pins nginx and its modules to one exact version, which blocks `apk upgrade`.
# The site needs none of the modules (static files + reverse proxy), so remove them and take the
# current nginx from the Alpine repository.
RUN apk del --no-cache nginx-module-geoip nginx-module-image-filter nginx-module-njs nginx-module-xslt \
 && apk add --no-cache --upgrade nginx \
 && apk upgrade --no-cache

# Runtime settings: where /api/v1 is proxied (service name on the compose network) and which
# path prefix the upstream expects ("/api/v1/" = real back-end, "/" = Prism mock).
ENV API_UPSTREAM=http://backend:3000 \
    API_PATH_PREFIX=/api/v1/

COPY frontend/docker/00-log-format.conf /etc/nginx/conf.d/00-log-format.conf
COPY frontend/docker/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/frontend/dist /usr/share/nginx/html

USER nginx
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:8080/healthz || exit 1
# nginx handles SIGQUIT (set by the base image) for a graceful shutdown on `docker stop`.
