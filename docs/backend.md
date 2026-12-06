# Back-end (stage 5)

REST API of **Mood Swing**: NestJS (TypeScript) + TypeORM + PostgreSQL 16. It implements every operation of the contract [`api/openapi.yaml`](../api/openapi.yaml) (18 operations under `/api/v1`) on top of the schema from stage 1 ([`database/`](../database/)).

- Code: [`backend/`](../backend/) (`backend/README.md` has the day-to-day commands)
- Live API: <https://mood-swing-api.onrender.com/api/v1/health>
- Live web app: <https://mood-swing-web.onrender.com>
- Interactive docs: [`api/docs/index.html`](../api/docs/index.html) (rendered from the same OpenAPI file)

## 1. Requirements and how each one is met

| Requirement | Implementation | How to check |
|---|---|---|
| Modern server framework | NestJS 11 on Node 22 | `backend/package.json` |
| Database and ORM | PostgreSQL 16, TypeORM 1.x. Entities map the existing tables; `synchronize` is **off** because the schema is owned by the reviewed SQL migrations (`database/00x_*.sql`) | `backend/src/database/` |
| Layered architecture, SOLID | controller → service → repository port → TypeORM adapter (section 3) | `backend/src/<module>/` |
| API description | OpenAPI 3.1, 18 operations. A contract test validates **every** response of the running API against the schemas | `npm run test:e2e` → `contract.e2e-spec.ts` |
| Centralised error handling | one global filter returns RFC 9457 `application/problem+json` with a stable `code` and a `traceId` | `src/common/http/problem.filter.ts` |
| Structured logging | JSON logs (pino), one line per request with `traceId`, status and duration; `Authorization` is redacted | `docker compose logs backend` |
| Deployed and reachable from outside | Render (Docker) + Render PostgreSQL, described in [`render.yaml`](../render.yaml) | section 8 |
| Unit tests of business logic, ≥ 70 % | 137 unit tests, **99.4 %** statements / 96 % branches of the business logic; the CI fails below 80 % | `npm run test:cov` |
| Automatic deployment from the repository | GitHub Actions: lint → tests → coverage gate → image → deploy hook | [`.github/workflows/backend.yml`](../.github/workflows/backend.yml) |
| No secrets in the repository | every setting is an environment variable; `.env` is git-ignored; the application refuses to start with a missing or weak `JWT_SECRET` | section 6 |
| No stubs instead of the database | every endpoint reads and writes PostgreSQL; the tests run against a real PostgreSQL loaded with the project migrations | `test/*.e2e-spec.ts` |
| Vulnerability check | `npm audit --omit=dev --audit-level=high` in CI: 0 vulnerabilities in production dependencies | section 6 |

Also from the "maximum grade" list: CI/CD with a quality gate (coverage), a correlation id per request (`X-Request-Id` → `traceId` in logs and error bodies).

## 2. Run it

**Everything in containers** (database + API + web app):

```bash
cp .env.example .env     # set POSTGRES_PASSWORD, BACKEND_DB_PASSWORD, REPORTING_DB_PASSWORD, JWT_SECRET
docker compose up --build
# web app  http://localhost:8080     API  http://localhost:8080/api/v1/health
# demo users (LOAD_DEMO_DATA=true): alice@example.com / bob@example.com / carol@example.com, password TestPass123!
```

**Development without Docker** (needs a PostgreSQL 16 with the migrations applied):

```bash
cd backend
cp .env.example .env     # DATABASE_URL, JWT_SECRET
npm ci
npm run build && npm run db:migrate     # applies 001, 002, 004, 007 (and 005 if SEED_DEMO_DATA=true)
npm run start:dev
```

**Tests**

```bash
npm test                 # unit tests, no database
npm run test:cov         # + coverage report and the 80 % gate
npm run test:e2e         # integration tests, needs DATABASE_URL (PostgreSQL with demo data)
```

## 3. Architecture

```mermaid
flowchart LR
    client([Browser / SPA]) -->|HTTPS JSON| ctrl
    subgraph API[NestJS application]
      ctrl[Controller<br/>HTTP, DTO validation] --> svc[Service<br/>business rules]
      svc --> port[(Repository port<br/>abstract class)]
      port -.implemented by.-> orm[TypeORM adapter<br/>SQL]
      guard[JwtAuthGuard] -.protects.-> ctrl
      filter[ProblemFilter] -.errors.-> client
    end
    orm --> db[(PostgreSQL 16)]
```

| Layer | Responsibility | Knows about |
|---|---|---|
| Controller (`*.controller.ts`) | route, status code, reading path/query/body; no logic | DTOs, service |
| DTO (`*.dto.ts`) | shape and limits of the input (class-validator) | nothing else |
| Service (`*.service.ts`, `ranking.ts`) | business rules: ranking, consent, ownership, idempotency, rate limit | repository **ports** only |
| Repository port (`*.repository.ts`) | what the service needs from storage, as an abstract class | plain types |
| Adapter (`*.repository.typeorm.ts`) | TypeORM / SQL that implements the port | database |

**SOLID in practice**

- *Single responsibility*: one reason to change per class (`LoginAttempts` only counts failures, `TokenService` only issues/checks tokens, `ProblemFilter` only formats errors).
- *Open/closed*: new error kinds are new `AppError` subclasses; the filter does not change.
- *Liskov*: every port has an in-memory/fake substitute used in the unit tests; services behave the same with it.
- *Interface segregation*: small ports per module (`UsersRepository`, `QuizRepository`, `PlaylistsRepository`, `CatalogRepository`, `ListeningRepository`, `FeedRepository`, `DatabaseProbe`, `PasswordHasher`, `Clock`).
- *Dependency inversion*: services depend on the abstract classes; the module wires `{ provide: Port, useClass: Adapter }`. Swapping the database or the hasher touches only wiring.

**Modules**: `auth` (register, login, logout, JWT, throttling) · `users` (profile, consent, erasure) · `quiz` · `playlists` (+ pure `ranking.ts`) · `catalog` (tracks, artists) · `listening` (events, idempotency) · `feed` · `health` · `common` (errors, filter, cursor, params) · `config` · `database` (entities, migration runner).

**Ranking** (`score = Σ mood weight × track tag weight × balance`) is a pure function. All arithmetic is done on integers (weights have 2 and 3 decimals), so it is exact. `test/ranking-parity.e2e-spec.ts` runs 20 quiz/weight combinations through the API and through the SQL function `generate_playlist` from stage 1 and requires identical positions, scores and "familiar" flags.

## 4. Endpoints

All paths start with `/api/v1`. "Auth" = `Authorization: Bearer <token>`.

| Method and path | Auth | Success | Errors |
|---|---|---|---|
| `POST /auth/register` | no | 201 | 409 `EMAIL_ALREADY_REGISTERED`, 422 |
| `POST /auth/login` | no | 200 | 401 `INVALID_CREDENTIALS`, 422, 429 `RATE_LIMITED` |
| `POST /auth/logout` | yes | 204 | 401 |
| `GET /users/me`, `PATCH /users/me`, `DELETE /users/me` | yes | 200 / 200 / 204 | 401, 422 |
| `DELETE /users/me/history` | yes | 204 | 401 |
| `GET /quiz` | yes | 200 | 401 |
| `POST /quiz-sessions` | yes | 201 | 401, 422 `QUIZ_INCOMPLETE` / `VALIDATION_ERROR` |
| `POST /quiz-sessions/{id}/playlists` | yes | 201 | 401, 404, 422 |
| `GET /playlists` (`limit`, `cursor`) | yes | 200 | 401, 422 |
| `GET /playlists/{id}` | yes | 200 | 401, 404 |
| `PUT /playlists/{id}/rating` | yes | 200 | 401, 404, 422 |
| `GET /tracks/{id}`, `GET /artists/{id}` | yes | 200 | 401, 404 |
| `POST /listening-events` (`Idempotency-Key`) | yes | 201 | 401, 403 `HISTORY_CONSENT_REQUIRED`, 404, 422 |
| `GET /feed` (`limit`, `cursor`) | yes | 200 | 401, 422 |
| `GET /health` | no | 200 / 503 | – |

**Errors** always look like this (`Content-Type: application/problem+json`):

```json
{ "type": "https://api.moodmusic.example/problems/validation-error", "title": "Validation failed",
  "status": 422, "code": "VALIDATION_ERROR", "detail": "One or more fields are invalid.",
  "traceId": "0f3a9c2e-…", "errors": [{ "field": "email", "message": "Must be a valid e-mail address." }] }
```

Unexpected errors return a generic 500 (`INTERNAL_ERROR`); the cause (stack, SQL) goes only to the log, together with the same `traceId`.

**Rules worth knowing**

- Other users' sessions and playlists answer **404**, not 403 (existence is not disclosed).
- Lists use keyset pagination: `nextCursor` is an opaque base64url value; a bad cursor is a 422.
- Listening history is stored only with consent (`403` otherwise); the database trigger `enforce_history_consent` is a second line of defence. The feed is empty without consent.
- `Idempotency-Key`: the same key from the same user within 24 h returns the first result and stores one event; concurrent duplicates share one execution.

## 5. Logging and correlation id

- Each request gets an id: the caller's `X-Request-Id` if it is 8–64 safe characters, otherwise a UUID. It is returned in the `X-Request-Id` header, written to every log line of the request as `traceId` and included in error bodies, so a user report can be matched to the server log.
- Log line example: `{"level":30,"req":{"id":"…","method":"GET","url":"/api/v1/health"},"traceId":"…","res":{"statusCode":200},"responseTime":3}`. Level is `warn` for 4xx and `error` for 5xx. `LOG_LEVEL` selects verbosity.
- Passwords, tokens and the `Authorization` header are never logged.

## 6. Security

| Topic | Decision |
|---|---|
| Passwords | bcrypt, cost 12 (`BCRYPT_COST`, never lower: the database CHECK rejects weaker hashes). Input of more than 72 bytes is refused instead of silently truncated. No plain text or fast hashes anywhere |
| Tokens | signed JWT (HS256, `@nestjs/jwt`, no custom crypto), 24 h, with a unique `jti`; algorithm pinned on verification (`none` is rejected, tested). Logout and account deletion put the `jti` on a deny-list |
| Brute force | 5 failed sign-ins per e-mail in 15 min → 429 with `Retry-After`. Unknown e-mail and wrong password give the same answer and take similar time (dummy hash) |
| Input | every body is validated by class-validator with `whitelist` + `forbidNonWhitelisted`; path ids and `limit` are validated; all SQL is parameterised (no string concatenation) |
| Transport and headers | `helmet` (CSP, HSTS, nosniff, …); CORS only for `CORS_ORIGINS`; HTTPS is terminated by Render |
| Secrets | only environment variables (`DATABASE_URL`, `JWT_SECRET`). `JWT_SECRET` must be ≥ 32 characters or the process exits at start. `.env` is git-ignored; CI uses throw-away values; the deploy hook is a GitHub secret |
| Database rights | in Docker the API connects as **`backend_app`** (member of `app_write`): it cannot change reference data and is not a superuser. The integration tests were run with this role |
| Dependencies | `npm audit --omit=dev` = 0 vulnerabilities; CI fails on *high*. (Development tooling — Jest — currently reports moderate advisories in transitive packages; they are not part of the image.) |
| Container | multi-stage build, runs as the non-root user `node`, production dependencies only, `HEALTHCHECK`, graceful shutdown on SIGTERM |

## 7. Tests

| Kind | Where | Count | What it proves |
|---|---|---|---|
| Unit | `src/**/*.spec.ts` | 137 | business rules without a database: ranking (ties, rounding, balance), quiz validation, consent, idempotency TTL, rate-limit window, JWT edge cases (tampered, expired, `none`, revoked), config validation, error mapping, DTO limits, migration runner, catalogue importer (mood mapping, HTTP pacing and retries, source clients, orchestration) |
| Integration | `test/*.e2e-spec.ts` | 52 | the real application against a real PostgreSQL with the project migrations: full user journeys, privacy between users, pagination, error bodies, trace id |
| Contract | `test/contract.e2e-spec.ts` | 5 | each response validates against `api/openapi.yaml` |
| Parity | `test/ranking-parity.e2e-spec.ts` | 20 | TypeScript ranking = SQL `generate_playlist` |

Coverage (unit run, business logic): **99.4 % statements, 96 % branches, 98 % functions**. Controllers, modules and the TypeORM adapters are excluded from this number on purpose (they contain no decisions; see `jest.config.js`) and are covered by the integration tests instead: running them with coverage over all of `src/` gives 93 % statements. The thresholds in `jest.config.js` (80 % statements/lines/functions, 70 % branches) make `npm run test:cov` and the CI fail on a regression.

## 8. CI/CD and deployment

**Pipeline** ([`.github/workflows/backend.yml`](../.github/workflows/backend.yml)), on every push and pull request that touches `backend/`, `database/` or `api/`:

1. `test` job — PostgreSQL 16 service, `npm ci`, ESLint, Prettier check, type check, `npm audit` (prod, high), unit tests with the coverage gate, build, apply the migrations with the project's own runner, integration tests (incl. contract and parity).
2. `image` job (push to `main` only) — builds [`backend/Dockerfile`](../backend/Dockerfile) and pushes `ghcr.io/<owner>/mood-swing-backend:sha-<commit>` and `:1.0.0` (never `latest`).
3. `deploy` job — calls the Render deploy hook, then polls `/api/v1/health` until the new version is healthy.

Nothing is deployed unless every check passed (`autoDeploy: false` in `render.yaml`).

**One-time setup on Render** (free tier):

1. Render → *New* → *Blueprint* → choose this repository. Render reads [`render.yaml`](../render.yaml) and creates the database `mood-swing-db`, the API `mood-swing-api` and the static web app `mood-swing-web`.
2. When asked, enter `CORS_ORIGINS` (the URL of the web app, e.g. `https://mood-swing-web.onrender.com`) and `VITE_API_BASE` (e.g. `https://mood-swing-api.onrender.com/api/v1`). `JWT_SECRET` and `DATABASE_URL` are filled in by Render.
3. On first start the API applies the SQL migrations itself (`RUN_MIGRATIONS=true`) and loads the demo catalogue (`SEED_DEMO_DATA=true`).
4. Automatic deployment: in the API service open *Settings → Deploy Hook*, copy the URL, and store it in GitHub → *Settings → Secrets and variables → Actions*: secret `RENDER_DEPLOY_HOOK_URL`; variable `PUBLIC_API_URL` (e.g. `https://mood-swing-api.onrender.com`).

Notes for reviewers: the free web service sleeps after 15 minutes without traffic (the first request takes up to a minute); the free database expires after about 30 days. Render's database user is the database owner, so there the API does not use the restricted `backend_app` role (that role exists in the Docker setup, section 6).

## 9. Configuration

| Variable | Required | Meaning | Default |
|---|---|---|---|
| `DATABASE_URL` | yes | `postgres://user:password@host:5432/db` (URL-encode special characters) | – |
| `JWT_SECRET` | yes | token signing key, ≥ 32 characters. Generate: `openssl rand -base64 48` | – |
| `PORT` | no | listening port | `3000` |
| `NODE_ENV` | no | `development` / `test` / `production` | `development` |
| `LOG_LEVEL` | no | pino level | `info` (`silent` in tests) |
| `CORS_ORIGINS` | no | comma-separated allowed browser origins | none (same-origin only) |
| `BCRYPT_COST` | no | bcrypt work factor, ≥ 12 | `12` |
| `JWT_EXPIRES_IN` | no | token lifetime in seconds | `86400` |
| `DB_SSL` | no | use TLS to the database (external connections) | `false` |
| `RUN_MIGRATIONS` | no | apply pending SQL migrations on start | `false` |
| `SEED_DEMO_DATA` | no | include `005_test_data.sql` when migrating (demo only) | `false` |
| `MIGRATIONS_DIR` | no | directory with the `.sql` files | `./migrations` (set in the image) |
| `APP_VERSION` | no | reported by `/health` | `1.0.0` |
| `IMPORT_*` | import only | see section 12 | – |

## 10. Changes to earlier stages

- **`database/007_playlist_requested_limit.sql`** (new): adds `playlist.requested_limit` (the contract returns `requestedLimit` and derives `limitationNotice` from it) and an index for "my sessions". Backward compatible (default 10); `generate_playlist` still works. `database/Dockerfile` and `docker/10-migrate.sh` apply it.
- **`database/004_reference_data.sql`**: the quiz options are inserted `ORDER BY` display order. Before, PostgreSQL could assign `option_id`s in any order, so ids did not match the examples in `openapi.yaml` (option 1 = "Low and tired"). Now they do (checked by the contract flow).
- **Compose / nginx**: `api-mock` is replaced by `backend` (networks `app` + `data`); nginx forwards `/api/v1` unchanged (`API_PATH_PREFIX`). The mock remains available through `docker-compose.mock.yml`.
- **Front-end**: `VITE_API_MOCK=false` is now the default in Compose; the Playwright scenarios also run against the real API: `E2E_REAL_API=1 E2E_PASSWORD='TestPass123!' API_PROXY_TARGET=http://localhost:3000 npx playwright test`.

## 11. Known limitations

- The deny-list of logged-out tokens, the login rate limiter and the idempotency cache are **in memory**: they are correct for one instance and reset on restart. With several instances they would move to Redis or a table (the ports `TokenDenylist`, `LoginAttempts`, `IdempotencyStore` are the only places to change).
- Until the importer (section 12) is run, the catalogue is the demo data from stage 1 (18 tracks). Mood tags are an approximation: community tags from MusicBrainz translated by a mapping table, not a measurement. Spotify embeds are not imported; the player is shown only for tracks for which a Deezer id was found.
- Tokens live 24 h and there is no refresh token; this follows the contract.
- Free-tier hosting limits (sleep, 30-day database) described above.

## 12. Catalogue import (real music data)

`npm run import:catalogue` (inside the image: `node dist/catalogue-import/import-cli.js`) fills the database with real tracks. It needs **no API keys and no accounts**: all three sources are open. (Last.fm was planned first, but it now requires a paid Pro subscription for an API key.)

| Step | Source | What is taken |
|---|---|---|
| 1 | ListenBrainz `lb-radio/tags` | most listened-to recordings of each of 19 genre tags (rock, classic/hard/alternative/indie/psychedelic rock, punk, post-punk, new wave, gothic rock, grunge, metal and its subgenres, blues, jazz, country), as MusicBrainz ids |
| 2 | MusicBrainz recording lookup | title, artist, year, duration and the community tags/genres of the recording |
| 3 | MusicBrainz artist lookup | country, year the group formed (groups only) and the artist's tags |
| 4 | Mapping table `mood-mapping.ts` | tags -> the 11 mood tags with weights (tag votes saturate at 5 votes; artist tags count 60 %); a track without any mood tag is skipped because it could never be recommended |
| 5 | Wikipedia summary API | a short artist description with a link (text CC BY-SA, shown with its source URL) |
| 6 | Deezer search (no key) | the id of the track, so the front-end can show Deezer's official player; only an exact artist + title match is accepted |

Rules that keep the catalogue on topic: artists that listeners tag as pop, dance, hip hop or country-pop are skipped (`artist-filter.ts`; "pop rock" and "pop punk" stay), and one run adds at most 4 tracks of one artist so a playlist is not filled with one name.

Properties: repeatable (upserts, no duplicates), a failing track is logged and skipped, requests are paced (MusicBrainz 1 per second) and retried on 429/5xx, the User-Agent names the project. Code: ports and pure logic are unit tested with fixtures; the SQL adapter is tested on real PostgreSQL with fake web services (`test/catalogue-import.e2e-spec.ts`). Imported tags are stored with source `MusicBrainz`, facts with source `Wikipedia`. The track page shows the official Deezer player in an iframe (`TrackPlayer.tsx`); ids are validated before they enter a URL, and no audio goes through this application.

**Run (locally, Docker):**

0. **Lyrics (migration 010).** Full lyrics are never stored. Every track gets a link to a licensed provider (Genius search page, added by the importer and by migration 010 for existing tracks). A short excerpt (at most 200 characters, enforced by a CHECK constraint) is stored only for texts in the public domain, together with its source; the curated example is the traditional song "Wayfaring Stranger" (Johnny Cash). Existing database: `docker compose exec -T db psql -U postgres -d musicmood < database/010_lyrics_links.sql`, then run the player backfill (below) so the track gets its Deezer player.
1. A database created before migrations 008 and 009 needs them once (they can be run repeatedly): `docker compose exec -T db psql -U postgres -d musicmood < database/008_wikipedia_source.sql` and the same for `database/009_more_rock_genres.sql` (a fresh `docker compose down -v && up` does it automatically). Migration 009 adds the genres punk, post-punk, new wave, goth, grunge, alternative and psychedelic as children of rock.
2. Rehearsal without writing: `docker compose run --rm -e IMPORT_DRY_RUN=true -e IMPORT_TRACKS_PER_GENRE=3 backend node dist/catalogue-import/import-cli.js`
3. Real run (about 15 tracks per tag, up to 285 tracks; 1-2 hours because MusicBrainz allows 1 request per second and each track needs 2-3 requests): `docker compose run --rm backend node dist/catalogue-import/import-cli.js`

**Run against Render:** from your computer, with the database's *External* connection string: `DATABASE_URL='postgres://...' DB_SSL=true npm run import:catalogue` in `backend/` after `npm run build`.

| Variable | Default | Meaning |
|---|---|---|
| `IMPORT_TRACKS_PER_GENRE` | `15` | tracks taken per genre tag, 1-100 |
| `IMPORT_GENRES` | all 19 tags | comma-separated subset, e.g. `punk,post-punk,gothic rock` |
| `IMPORT_DRY_RUN` | `false` | read and map, write nothing |
| `IMPORT_PLAYERS_ONLY` | `false` | do not import tracks, only look up Deezer players for tracks that have none (about a minute) |
| `IMPORT_CONTACT` | repository URL | put your e-mail here: it goes into the User-Agent so MusicBrainz can reach you |
