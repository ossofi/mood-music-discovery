# Containerization

Mood Swing runs in three containers. One command starts them all:

```bash
cp .env.example .env          # then change the passwords in .env
docker compose up --build     # first start takes a few minutes
```

Open **http://localhost:8080**. Stop with `Ctrl+C`; remove containers with `docker compose down` (add `-v` to also delete the database volume).

> **Status of the back-end.** The real back-end does not exist yet. The API is replaced by a mock server that returns the example responses of the OpenAPI contract (`api/openapi.yaml`). The database container is complete (schema, roles, reference data) and waits for the back-end; nothing in the compose file connects to it yet. See [What is not done](#what-is-not-done).

## Requirements checklist: claimed → where → how to check

| Claimed in the criterion | Where it is implemented | How to check |
|---|---|---|
| A separate Dockerfile for each service | [`frontend/Dockerfile`](../frontend/Dockerfile), [`api/Dockerfile`](../api/Dockerfile), [`database/Dockerfile`](../database/Dockerfile) | `ls */Dockerfile` |
| `.dockerignore` | [`.dockerignore`](../.dockerignore) (front-end, context = repo root), [`api/.dockerignore`](../api/.dockerignore), [`database/.dockerignore`](../database/.dockerignore) | `docker build` context size is small; no `node_modules`, `.git`, `.env` inside images (`docker run --rm --entrypoint sh mood-swing/frontend:1.0.0 -c "ls -a /usr/share/nginx/html"`) |
| Layers ordered: stable first, changing last | Dependency manifest and `npm ci` come before the sources in `frontend/Dockerfile`; migrations before the init script in `database/Dockerfile` | Change a file in `frontend/src` and rebuild: the `npm ci` step shows `CACHED` |
| All settings through ENV, nothing hardcoded | `ENV`/`ARG` in the Dockerfiles, `environment:` in [`docker-compose.yml`](../docker-compose.yml), values in [`.env.example`](../.env.example) | `docker compose config` prints the resolved configuration |
| Volumes for persistent data | `pgdata` volume for PostgreSQL in `docker-compose.yml`; `VOLUME` in `database/Dockerfile` | `docker volume ls`; data survives `docker compose down` and `up` |
| Ports (`EXPOSE`) | `EXPOSE 8080` / `4010` / `5432` in the three Dockerfiles | `docker compose ps` |
| Image size is reasonable, multi-stage build | Front-end: Node build stage, nginx runtime stage. API mock: install stage, runtime stage. Alpine bases everywhere | [`containerization-metrics.md`](containerization-metrics.md) (before/after table), `docker image ls "mood-swing/*"` |
| Package cache cleaned, no build tools in the final image | `npm cache clean --force`; compilers and `node_modules` of the front-end stay in the build stage | `docker history mood-swing/frontend:1.0.0` |
| No secrets in images or in the repository | Passwords come only from `.env` (git-ignored) at run time; `.env.example` has placeholders | `git ls-files | grep -E '(^|/)\.env$'` prints nothing; `docker history --no-trunc mood-swing/frontend:1.0.0 | grep -i password` prints nothing |
| Non-root user | Front-end: `USER nginx` (nginx-unprivileged). API mock: `USER node`. Database: `USER postgres` | `docker compose exec frontend id`, `docker compose exec api-mock id`, `docker compose exec db id` (none is `uid=0`) |
| Versioned images, no `latest` | `image: mood-swing/<name>:${IMAGE_TAG}` (default `1.0.0`); base images use pinned major/minor tags | `docker image ls "mood-swing/*"` |
| `docker-compose.yml`, all services start with `docker compose up` | [`docker-compose.yml`](../docker-compose.yml) | `docker compose up --build`, then `docker compose ps` shows 3 services `healthy` |
| `depends_on` between services | `frontend` waits for `api-mock` to be `healthy` | `docker compose up` order in the log |
| Isolated networks | `app` (frontend ↔ API mock) and `data` (`internal: true`, database only: no route to the outside) | `docker network inspect mood-swing_data` shows `"Internal": true` |
| Volumes for the database | `pgdata` | see above |
| Variables from `.env`, plus `.env.example` | `${VAR}` substitution in compose; required passwords use `${VAR:?message}` so the stack refuses to start without them | `docker compose config` without `.env` fails with a clear message |
| README with launch instructions | this file, section "Quick start" and [README.md](../README.md) | follow the steps |
| Description of each image and container, ENV list, diagram, RAM/CPU | sections below | read |
| **Extra (higher grade)** | | |
| Healthcheck for every container | `HEALTHCHECK` in each Dockerfile and `healthcheck:` in compose | `docker compose ps` (status `healthy`) |
| Resource limits | `deploy.resources.limits` for every service | `docker stats --no-stream` |
| Graceful shutdown | nginx stops on `SIGQUIT`; `init: true` and `exec` give Prism `SIGTERM`; PostgreSQL has `stop_grace_period: 30s` | `docker compose stop` finishes without waiting for the 10-second kill timeout |
| Restart policy | `restart: unless-stopped` | `docker kill` a container: it comes back |
| Structured (JSON) logs | nginx writes one JSON object per request to stdout; compose rotates logs (`json-file`, 10 MB × 3) | `docker compose logs frontend` |
| Separate compose files for dev / test | [`docker-compose.dev.yml`](../docker-compose.dev.yml) (publishes DB and API ports), [`docker-compose.test.yml`](../docker-compose.test.yml) (runs the 29 database tests) | commands in [Environments](#environments) |
| Build cache / old image clean-up | [`scripts/docker-clean.sh`](../scripts/docker-clean.sh) | run it |
| Metrics: build time, sizes before/after, cold start | [`scripts/measure-containers.sh`](../scripts/measure-containers.sh) writes [`containerization-metrics.md`](containerization-metrics.md); the "before" image is [`frontend/Dockerfile.naive`](../frontend/Dockerfile.naive) | run the script |

## Architecture

```mermaid
flowchart LR
  user([Browser]) -->|http :8080| fe

  subgraph app [network app]
    fe["frontend<br/>nginx-unprivileged :8080<br/>static SPA + /api/v1 proxy"]
    api["api-mock<br/>Prism :4010<br/>responses from openapi.yaml"]
  end

  subgraph data ["network data (internal, no outside access)"]
    db[("db<br/>PostgreSQL 16 :5432")]
    vol[(volume pgdata)]
  end

  fe -->|"/api/v1/* -> /*"| api
  db --- vol
  be["future back-end<br/>(not built yet)"] -.->|joins app + data| api
  be -.-> db
```

Build pipeline of the front-end image:

```mermaid
flowchart LR
  A["repo root<br/>(frontend/ + design/tokens)"] --> B["stage build<br/>node:22-alpine<br/>npm ci, tsc, vite build"]
  B -->|"only dist/ (~1 MB)"| C["stage runtime<br/>nginx-unprivileged:1.28-alpine"]
  D["default.conf.template<br/>00-log-format.conf"] --> C
  C --> E["mood-swing/frontend:1.0.0"]
```

Request flow: the browser loads the SPA from nginx. Calls to `/api/v1/...` go to nginx, which removes the `/api/v1` prefix and forwards them to `api-mock` (the mock serves the same paths without the prefix, as written in `api/openapi.yaml`). With the default `VITE_API_MOCK=true` the SPA is built with the in-browser mock (MSW) instead, so the demo does not depend on the API container responses; set it to `false` in `.env` and rebuild to route calls through nginx to `api-mock`.

## Images

| Image | Purpose | Base image and why | Main optimisations |
|---|---|---|---|
| `mood-swing/frontend` | Serves the built React SPA and proxies `/api/v1` | Build: `node:22-alpine` (LTS, small). Runtime: `nginxinc/nginx-unprivileged:1.28-alpine` (official, runs as non-root on port 8080, alpine is small) | Multi-stage: Node, `node_modules` and sources are not in the final image, only `dist/` (about 1 MB). Dependency layer is cached. `npm ci` uses a BuildKit cache mount. gzip and long cache headers for hashed assets |
| `mood-swing/api-mock` | Prism mock server for `api/openapi.yaml` | `node:22-alpine` (Prism is a Node tool) | Multi-stage: only `@stoplight/prism-cli` is installed, not Redocly and other dev tools. npm cache cleaned. Runs as `node` |
| `mood-swing/db` | PostgreSQL 16 with the project schema | `postgres:16-alpine` (official image, alpine variant) | Only the six SQL files and one script are copied (`.dockerignore` excludes docs and diagrams). Migrations run on the first start from environment variables, so no password is baked into the image |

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
| `api-mock` | Stands in for the REST API: example responses from the OpenAPI contract | not published; `4010` only on network `app` (published in the dev override) | none | `wget --spider http://127.0.0.1:4010/health` every 15 s | 0.5 CPU, 256 MB |
| `db` | PostgreSQL with schema, roles and reference data | not published; `5432` only on the internal network `data` (published as `5433` in the dev override) | `pgdata` → `/var/lib/postgresql/data` (database files) | `pg_isready -h 127.0.0.1` every 10 s (TCP, so it turns healthy only after the init scripts have finished) | 1 CPU, 512 MB |

Restart policy of all three: `unless-stopped`. All containers write logs to stdout/stderr only.

## Environment variables

Values are set in `.env` (copy of [`.env.example`](../.env.example)).

| Variable | Used by | Meaning | Default |
|---|---|---|---|
| `IMAGE_TAG` | compose | Version tag of the three images | `1.0.0` |
| `FRONTEND_PORT` | compose | Host port of the web app | `8080` |
| `POSTGRES_USER` | db | Administrator login | `postgres` |
| `POSTGRES_PASSWORD` | db | Administrator password. **Required** | none |
| `POSTGRES_DB` | db | Database name | `musicmood` |
| `BACKEND_DB_PASSWORD` | db | Password of the role `backend_app` (used by the future API). **Required** | none |
| `REPORTING_DB_PASSWORD` | db | Password of the read-only role `reporting_ro`. **Required** | none |
| `LOAD_DEMO_DATA` | db | `true` loads `005_test_data.sql` (demo data, development only) | `false` (`.env.example`: `true`) |
| `VITE_API_MOCK` | frontend (build) | `true` = SPA uses the in-browser mock (MSW); `false` = SPA calls `/api/v1` | `true` |
| `VITE_API_BASE` | frontend (build) | API base path used by the SPA | `/api/v1` |
| `API_UPSTREAM` | frontend (run) | Where nginx proxies `/api/v1` | `http://api-mock:4010` |
| `PORT` | api-mock | Port Prism listens on | `4010` |

`VITE_*` values are compiled into the static bundle: changing them needs `docker compose up --build`.

## Environments

```bash
# development: also publishes db on :5433 and the API mock on :4010, loads demo data
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build

# database tests (29 checks; expect 29 lines "NOTICE:  PASS" and exit code 0)
docker compose down -v
docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm db-tests
```

The base `docker-compose.yml` is the production-like configuration: no database or API ports are published, no demo data unless you ask for it.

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
- The database network is `internal`: the database has no route to the outside and no published port in the base configuration.
- Compose refuses to start when a required password is missing (`${VAR:?...}`).
- nginx sends `X-Content-Type-Options`, `X-Frame-Options` and `Referrer-Policy` headers and hides its version.
- Base images are official images with pinned major/minor tags. A vulnerability scan has not been run (see below).

## What is not done

Stated openly so the table above is not read as more than it is.

- **No real back-end container.** `api-mock` returns fixed examples, so the app has no working server-side logic. The database container is not connected to anything yet; it is verified by its own tests (`docker-compose.test.yml`).
- **Not done from the "maximum" list:** custom base image, Prometheus metrics, centralised logging, debugger mode, Docker secrets or an external vault, network policies beyond the two isolated networks, and a production compose file separate from the base one.
- **JSON logs** are produced only by nginx. Prism and PostgreSQL write plain text.
- **No vulnerability scan** (for example `docker scout cves` or `trivy image`) has been run on the final images.
- The Dockerfiles and compose files were checked with `docker compose config`, ShellCheck and a test build of the front-end sources outside Docker. The numbers in `containerization-metrics.md` come from running `scripts/measure-containers.sh` on the author's machine; the file is regenerated by that script.
