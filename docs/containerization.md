# Containerization

Mood Swing runs in three containers. One command starts them all:

```bash
./scripts/init-env.sh         # creates .env with random passwords (or: cp .env.example .env and fill in the empty values)
docker compose up --build     # first start takes a few minutes
```

Open **http://localhost:8080** (the port is published on this computer only; set `FRONTEND_BIND=0.0.0.0` in `.env` to open it to the network). Stop with `Ctrl+C`; remove containers with `docker compose down` (add `-v` to also delete the database volume).

> **Status of the back-end (stage 5).** The compose file now runs the real back-end (NestJS, see [`backend.md`](backend.md)) between the web app and the database. The Prism mock from stage 4 is kept for front-end work without a database: `docker-compose.mock.yml`. Sections below were written for stage 4 and updated where the back-end changes them. See [What is not done](#what-is-not-done).

## Requirements checklist: claimed → where → how to check

| Claimed in the criterion | Where it is implemented | How to check |
|---|---|---|
| A separate Dockerfile for each service | [`frontend/Dockerfile`](../frontend/Dockerfile), [`api/Dockerfile`](../api/Dockerfile), [`database/Dockerfile`](../database/Dockerfile) | `ls */Dockerfile` |
| `.dockerignore` | [`.dockerignore`](../.dockerignore) (front-end, context = repo root), [`api/.dockerignore`](../api/.dockerignore), [`database/.dockerignore`](../database/.dockerignore) | `docker build` context size is small; no `node_modules`, `.git`, `.env` inside images (`docker run --rm --entrypoint sh mood-swing/frontend:1.0.0 -c "ls -a /usr/share/nginx/html"`) |
| Layers ordered: stable first, changing last | Dependency manifest and `npm ci` come before the sources in `frontend/Dockerfile`; migrations before the init script in `database/Dockerfile` | Change a file in `frontend/src` and rebuild: the `npm ci` step shows `CACHED` |
| All settings through ENV, nothing hardcoded | `ENV`/`ARG` in the Dockerfiles, `environment:` in [`docker-compose.yml`](../docker-compose.yml), values in [`.env.example`](../.env.example) | `docker compose config` prints the resolved configuration |
| Volumes for persistent data | `pgdata` volume for PostgreSQL in `docker-compose.yml`; `VOLUME` in `database/Dockerfile` | `docker volume ls`; data survives `docker compose down` and `up` |
| Ports (`EXPOSE`) | `EXPOSE 8080` / `3000` / `4010` / `5432` in the Dockerfiles. Only the web port is published, and only on `127.0.0.1` by default (`FRONTEND_BIND`) | `docker compose ps` |
| Image size is reasonable, multi-stage build | Front-end: Node build stage, nginx runtime stage. Back-end: build, production-dependencies and runtime stages. API mock: install stage, runtime stage. Alpine bases everywhere | [`containerization-metrics.md`](containerization-metrics.md) (before/after table), `docker image ls "mood-swing/*"` |
| Package cache cleaned, no build tools in the final image | `npm cache clean --force`; compilers and `node_modules` of the front-end stay in the build stage | `docker history mood-swing/frontend:1.0.0` |
| No secrets in images or in the repository | Passwords come only from `.env` (git-ignored) at run time; `.env.example` has empty values (compose refuses to start until they are set) and `scripts/init-env.sh` generates random ones | `git ls-files | grep -E '(^|/)\.env$'` prints nothing; `docker history --no-trunc mood-swing/frontend:1.0.0 | grep -i password` prints nothing |
| Non-root user | Front-end: `USER nginx` (nginx-unprivileged). Back-end and API mock: `USER node`. Database: `USER postgres` | `docker compose exec frontend id`, `docker compose exec backend id`, `docker compose exec db id` (none is `uid=0`) |
| Versioned images, no `latest` | `image: mood-swing/<name>:${IMAGE_TAG}` (default `1.0.0`); base images use pinned major/minor tags | `docker image ls "mood-swing/*"` |
| `docker-compose.yml`, all services start with `docker compose up` | [`docker-compose.yml`](../docker-compose.yml) | `docker compose up --build`, then `docker compose ps` shows 3 services `healthy` |
| `depends_on` between services | `backend` waits for `db` to be `healthy`; `frontend` waits for `backend` to be `healthy` | `docker compose up` order in the log |
| Isolated networks | `app` (frontend ↔ back-end) and `data` (`internal: true`, back-end ↔ database: no route to the outside). Only the back-end is on both | `docker network inspect mood-swing_data` shows `"Internal": true` |
| Volumes for the database | `pgdata` | see above |
| Variables from `.env`, plus `.env.example` | `${VAR}` substitution in compose; required passwords use `${VAR:?message}` so the stack refuses to start without them | `docker compose config` without `.env` fails with a clear message |
| README with launch instructions | this file, section "Quick start" and [README.md](../README.md) | follow the steps |
| Description of each image and container, ENV list, diagram, RAM/CPU | sections below | read |
| **Extra (higher grade)** | | |
| Healthcheck for every container | `HEALTHCHECK` in each Dockerfile and `healthcheck:` in compose | `docker compose ps` (status `healthy`) |
| Resource limits | `deploy.resources.limits` for every service | `docker stats --no-stream` |
| Graceful shutdown | nginx stops on `SIGQUIT`; `init: true` and `exec` give Prism `SIGTERM`; PostgreSQL has `stop_grace_period: 30s` | `docker compose stop` finishes without waiting for the 10-second kill timeout |
| Restart policy | `restart: unless-stopped` | `docker kill` a container: it comes back |
| Structured (JSON) logs | nginx and the back-end (pino) write one JSON object per line to stdout; compose rotates logs (`json-file`, 10 MB × 3) | `docker compose logs frontend backend` |
| Separate compose files for dev / test | [`docker-compose.dev.yml`](../docker-compose.dev.yml) (publishes DB and API ports), [`docker-compose.test.yml`](../docker-compose.test.yml) (runs the 29 database tests) | commands in [Environments](#environments) |
| Build cache / old image clean-up | [`scripts/docker-clean.sh`](../scripts/docker-clean.sh) (all four images) | run it |
| Image vulnerability scan | [`scripts/scan-images.sh`](../scripts/scan-images.sh) (Grype) writes [`containerization-scan.md`](containerization-scan.md); results and remaining findings are explained [below](#result-of-the-vulnerability-scan) | `brew install grype`, then run the script |
| Metrics: build time, sizes before/after, cold start | [`scripts/measure-containers.sh`](../scripts/measure-containers.sh) writes [`containerization-metrics.md`](containerization-metrics.md); the "before" image is [`frontend/Dockerfile.naive`](../frontend/Dockerfile.naive) | run the script |

## Architecture

```mermaid
flowchart LR
  user([Browser]) -->|http :8080| fe

  subgraph app [network app]
    fe["frontend<br/>nginx-unprivileged :8080<br/>static SPA + /api/v1 proxy"]
    api["backend<br/>NestJS :3000<br/>/api/v1"]
  end

  subgraph data ["network data (internal, no outside access)"]
    db[("db<br/>PostgreSQL 16 :5432")]
    vol[(volume pgdata)]
  end

  fe -->|"/api/v1/*"| api
  api -->|"backend_app role"| db
  db --- vol
```

The back-end is the only service attached to both networks. `docker-compose.mock.yml` replaces it with the Prism mock for front-end work (nginx then strips the `/api/v1` prefix: `API_PATH_PREFIX=/`).

Build pipeline of the front-end image:

```mermaid
flowchart LR
  A["repo root<br/>(frontend/ + design/tokens)"] --> B["stage build<br/>node:22-alpine<br/>npm ci, tsc, vite build"]
  B -->|"only dist/ (~1 MB)"| C["stage runtime<br/>nginx-unprivileged:1.28-alpine"]
  D["default.conf.template<br/>00-log-format.conf"] --> C
  C --> E["mood-swing/frontend:1.0.0"]
```

Request flow: the browser loads the SPA from nginx. Calls to `/api/v1/...` go to nginx, which forwards them unchanged to `backend`; the back-end reads and writes PostgreSQL as the restricted role `backend_app`. The SPA is built with `VITE_API_MOCK=false`; set it to `true` in `.env` and rebuild to use the in-browser mock (MSW) instead.

## Images

| Image | Purpose | Base image and why | Main optimisations |
|---|---|---|---|
| `mood-swing/frontend` | Serves the built React SPA and proxies `/api/v1` | Build: `node:22-alpine` (LTS, small). Runtime: `nginxinc/nginx-unprivileged:1.28-alpine` (official, runs as non-root on port 8080, alpine is small) | Multi-stage: Node, `node_modules` and sources are not in the final image, only `dist/` (about 1 MB). Dependency layer is cached. `npm ci` uses a BuildKit cache mount. gzip and long cache headers for hashed assets |
| `mood-swing/backend` | NestJS REST API | `node:22-alpine` | Multi-stage: TypeScript build, production dependencies only (`npm ci --omit=dev`), compiled JS + SQL migrations copied to a clean stage. Runs as `node` |
| `mood-swing/api-mock` | Prism mock server for `api/openapi.yaml` | `node:22-alpine` (Prism is a Node tool) | Multi-stage: only `@stoplight/prism-cli` is installed, not Redocly and other dev tools. npm cache cleaned. Runs as `node` |
| `mood-swing/db` | PostgreSQL 16 with the project schema | `postgres:16-alpine` (official image, alpine variant) | Only the SQL migrations and one script are copied (`.dockerignore` excludes docs and diagrams). Migrations run on the first start from environment variables, so no password is baked into the image |

Final image sizes and build times are measured by `scripts/measure-containers.sh` and written to [`containerization-metrics.md`](containerization-metrics.md).

### Layer caching strategy

1. Least-changing first: `package.json` + `package-lock.json` → `npm ci` → sources → build. Editing code reuses the cached dependency layer (the most expensive one).
2. `.dockerignore` keeps `node_modules`, `.git`, `dist`, tests and documentation out of the context, so unrelated changes do not invalidate `COPY` layers.
3. BuildKit cache mount (`--mount=type=cache`) keeps the npm download cache between builds without storing it in a layer.
4. Settings that change often (`VITE_*`, `API_UPSTREAM`, passwords) are declared late (`ARG`/`ENV` after dependencies) or only at run time.

## Containers

| Container | Role | Ports (host → container) | Volumes | Healthcheck | Limits |
|---|---|---|---|---|---|
| `frontend` | Web server and reverse proxy. Entry point for the user | `8080` (`FRONTEND_PORT`) → `8080` | none (stateless) | `wget --spider http://127.0.0.1:8080/healthz` every 15 s | 0.5 CPU, 128 MB |
| `backend` | REST API (stage 5) | not published; `3000` only on network `app` (published in the dev override) | none | `wget --spider http://127.0.0.1:3000/api/v1/health` every 15 s | 0.5 CPU, 256 MB |
| `db` | PostgreSQL with schema, roles and reference data | not published; `5432` only on the internal network `data` (published as `5433` in the dev override) | `pgdata` → `/var/lib/postgresql/data` (database files) | `pg_isready -h 127.0.0.1` every 10 s (TCP, so it turns healthy only after the init scripts have finished) | 1 CPU, 512 MB |

Restart policy of all three: `unless-stopped`. All containers write logs to stdout/stderr only.

## Environment variables

Values are set in `.env` (copy of [`.env.example`](../.env.example)).

| Variable | Used by | Meaning | Default |
|---|---|---|---|
| `IMAGE_TAG` | compose | Version tag of the three images | `1.0.0` |
| `FRONTEND_PORT` | compose | Host port of the web app | `8080` |
| `FRONTEND_BIND` | compose | Interface the web port is published on: `127.0.0.1` (this computer) or `0.0.0.0` (whole network) | `127.0.0.1` |
| `POSTGRES_USER` | db | Administrator login | `postgres` |
| `POSTGRES_PASSWORD` | db | Administrator password. **Required**, empty in `.env.example` | none |
| `POSTGRES_DB` | db | Database name | `musicmood` |
| `BACKEND_DB_PASSWORD` | db | Password of the role `backend_app` (used by the API). **Required** | none |
| `REPORTING_DB_PASSWORD` | db | Password of the read-only role `reporting_ro`. **Required** | none |
| `LOAD_DEMO_DATA` | db | `true` loads `005_test_data.sql` (demo data, development only) | `false` (`.env.example`: `true`) |
| `VITE_API_MOCK` | frontend (build) | `true` = SPA uses the in-browser mock (MSW); `false` = SPA calls `/api/v1` | `false` |
| `VITE_API_BASE` | frontend (build) | API base path used by the SPA | `/api/v1` |
| `API_UPSTREAM` | frontend (run) | Where nginx proxies `/api/v1` | `http://backend:3000` |
| `API_PATH_PREFIX` | frontend (run) | Path the upstream expects: `/api/v1/` (back-end) or `/` (mock) | `/api/v1/` |
| `JWT_SECRET`, `CORS_ORIGINS`, `LOG_LEVEL` | backend | See [`backend.md`](backend.md#9-configuration) | `JWT_SECRET` required (empty in `.env.example`) |

`VITE_*` values are compiled into the static bundle: changing them needs `docker compose up --build`.

## Environments

```bash
# development: also publishes db on :5433 and the API on :3000, loads demo data
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build

# database tests (29 checks; expect 29 lines "NOTICE:  PASS" and exit code 0)
docker compose down -v
docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm db-tests
```

The base `docker-compose.yml` is the production-like configuration: no database or API ports are published, no demo data unless you ask for it.

## How to check the behaviour

Commands only: the output depends on the machine, so no numbers are claimed here.

**1. The chain browser → nginx → back-end → database really works** (with `VITE_API_MOCK=false`, the default, the SPA does not use the in-browser mock):

```bash
docker compose up -d --build --wait
curl -s http://localhost:8080/api/v1/health            # {"status":"ok","database":"up",...} comes from the back-end through nginx
docker compose exec backend wget -qO- http://127.0.0.1:3000/api/v1/health
docker compose logs frontend | tail -3                  # nginx access log line for /api/v1/health (JSON)
docker compose logs backend  | tail -3                  # the back-end's own JSON log line for that request
```

`"database":"up"` is only reported after the back-end has run a query against PostgreSQL, so the answer proves all three links. With `VITE_API_MOCK=true` (mock build) the browser talks to MSW instead; the `api-mock` container and its `depends_on`/healthcheck are only used by `docker-compose.mock.yml` for front-end work and are not part of the default stack.

**2. The database initialises under `USER postgres` on a named volume, and data survives**:

```bash
docker compose exec db id                               # uid=70(postgres), not root
docker compose exec db psql -U postgres -d musicmood -c "SELECT count(*) FROM track;"
docker compose down                                     # keeps the volume pgdata
docker compose up -d --wait
docker compose exec db psql -U postgres -d musicmood -c "SELECT count(*) FROM track;"   # same number
docker volume ls | grep pgdata
```

`docker compose down -v` deletes the volume and with it the data: the next start runs the init script again on an empty volume (schema and reference data come back, user data does not). This is the intended difference between `down` and `down -v`.

**3. Graceful stop**:

```bash
time docker compose stop
docker compose ps -a           # exit codes: 0 for a clean stop, 137 would mean the kill timeout was reached
```

Each service gets its own stop signal. The back-end receives `SIGTERM` (`init: true` forwards it to Node, and `app.enableShutdownHooks()` in `backend/src/main.ts` lets in-flight requests finish within `stop_grace_period: 20s`). nginx stops on `SIGQUIT`, which is a graceful stop: it finishes current requests first. The official PostgreSQL image stops on `SIGINT` (fast shutdown): running transactions are rolled back, connections are closed by the server, and the database files stay consistent; `stop_grace_period: 30s` leaves time for that. Clients such as the back-end reconnect on the next start. Measured on the author's Mac on 2026-12-18: `docker compose exec db id` printed `uid=70(postgres) gid=70(postgres)`, and `time docker compose stop` stopped the whole stack in about 0.7 s (front-end 0.3 s, back-end 0.2 s, database 0.1 s), far below the grace periods, so no container needed the kill timeout.

## Result of the vulnerability scan

Scanner: Grype 0.124.0 on the four project images (`scripts/scan-images.sh`, run on 2026-12-18 on the author's Mac, linux/arm64 images). The full per-image list is in [`containerization-scan.md`](containerization-scan.md).

| Image | Critical | High | Medium | Low | First scan (before hardening): Critical / High |
|---|---|---|---|---|---|
| `mood-swing/frontend` | 0 | 12 | 10 | 0 | 53 / 210 |
| `mood-swing/backend` | 0 | 9 | 3 | 0 | 1 / 43 |
| `mood-swing/api-mock` | 0 | 12 | 7 | 1 | 2 / 74 |
| `mood-swing/db` | 0 | 9 | 3 | 0 | 0 / 9 |

**What was changed because of the scan**

- `apk upgrade --no-cache` in every runtime stage installs the OS package fixes published after the base image was built (curl, OpenSSL, brotli and others).
- Front-end: the base image pins nginx and four optional modules to one exact version, so `apk upgrade` could not update nginx (9 Critical and 11 High findings in nginx alone). The modules are not used by this site, so they were removed and nginx was upgraded from `1.28.2-r1` to `1.28.3-r12`. The site and the `/api/v1` proxy were checked afterwards (`curl http://localhost:8080/` returns 200, `curl http://localhost:8080/api/v1/health` returns `"status":"ok"`).
- Back-end and API mock: npm is removed from the runtime image (only `node` is needed to run), which removed most findings that came from npm's own dependencies.

**What remains, and why it was not hidden**

- `busybox`, `busybox-binsh` and `ssl_client` (Alpine packages, present in every image, several CVEs each): the vulnerability database lists fixed versions, but the Alpine 3.23 repository offered no newer version when checked (`apk list --upgradable` in the front-end image listed only nginx). These are fixed by a later base-image rebuild, so the scan is re-run and the images are rebuilt with `docker compose build --pull` before each release.
- `lodash` and `@faker-js/faker` in `api-mock`: dependencies of the Prism mock server (a front-end development tool). They are not part of the default stack (`docker compose up` starts frontend, backend and db only), and updating them means a newer Prism release.
- Medium and Low findings are counted in the table and are not analysed one by one.

The numbers are the scanner's output at one point in time: vulnerability databases change daily, so a later run gives different counts.

## Resource requirements

| | CPU | RAM |
|---|---|---|
| Limits in `docker-compose.yml` (sum of all containers) | 2.0 cores | 896 MB |
| Minimum to run the stack | 2 cores | 1 GB free for Docker |
| Minimum to build the images | 2 cores | 2 GB (the front-end build runs `tsc` and Vite) |

Disk: about 1 GB for images and build cache. The limits are configured values; the measured idle usage is in [`containerization-metrics.md`](containerization-metrics.md).

## Security notes

- No secret is stored in a Dockerfile, an image or the repository; passwords exist only in the local `.env` (ignored by Git).
- All three containers run as non-root users.
- Base images are patched at build time: every runtime stage runs `apk upgrade --no-cache` (OS package fixes published after the base image was built). The front-end image also drops the four optional nginx modules (geoip, image-filter, njs, xslt) that the site does not use, which lets nginx itself be upgraded (the base image pins it to one exact version). The Node runtime images (back-end, API mock) have npm removed because the runtime only needs `node`. Rebuild with `docker compose build --pull` to pick up newer base images.
- The database network is `internal`: the database has no route to the outside and no published port in the base configuration.
- `.env.example` contains no passwords: every secret is empty, so a copy that is not edited does not start (`${VAR:?...}`). `scripts/init-env.sh` creates `.env` with random values and mode 600.
- The web port is published on `127.0.0.1` only unless `FRONTEND_BIND` is changed.
- nginx sends `X-Content-Type-Options`, `X-Frame-Options` and `Referrer-Policy` headers and hides its version.
- Base images are official images with pinned major/minor tags. Vulnerability scan: [`scripts/scan-images.sh`](../scripts/scan-images.sh), report in [`containerization-scan.md`](containerization-scan.md), explanation in [Result of the vulnerability scan](#result-of-the-vulnerability-scan).

## What is not done

Stated openly so the table above is not read as more than it is.

- **Back-end container:** added in stage 5. The image is built by the CI and by `docker compose up --build` on the author's machine, and the same Dockerfile is deployed on Render. The application is also tested against PostgreSQL 16 directly.
- **Not done from the "maximum" list:** custom base image, Prometheus metrics, centralised logging, debugger mode, Docker secrets or an external vault, network policies beyond the two isolated networks, and a production compose file separate from the base one.
- **JSON logs** are produced by nginx and the back-end. Prism and PostgreSQL write plain text.
- **Vulnerability scan:** done by hand with `scripts/scan-images.sh` (Grype), not yet a step of the CI pipeline. Some High findings remain and are listed openly in [Result of the vulnerability scan](#result-of-the-vulnerability-scan).
- The Dockerfiles and compose files were checked with `docker compose config`, ShellCheck and a test build of the front-end sources outside Docker. The numbers in `containerization-metrics.md` come from running `scripts/measure-containers.sh` on the author's machine; the file is regenerated by that script.
