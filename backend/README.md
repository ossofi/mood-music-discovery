# Mood Swing back-end

NestJS + TypeORM + PostgreSQL REST API. Full documentation: [`docs/backend.md`](../docs/backend.md). Contract: [`api/openapi.yaml`](../api/openapi.yaml).

```bash
cp .env.example .env     # DATABASE_URL, JWT_SECRET (>= 32 chars)
npm ci
npm run build && npm run db:migrate
npm run start:dev        # http://localhost:3000/api/v1/health
```

| Script | What it does |
|---|---|
| `npm test` / `npm run test:cov` | unit tests (no database) / with coverage and the 80 % gate |
| `npm run test:e2e` | integration + contract + parity tests (needs `DATABASE_URL`, a database with demo data) |
| `npm run lint`, `format:check`, `typecheck` | static checks |
| `npm run audit:prod` | vulnerabilities in production dependencies (fails on high) |
| `npm run build` / `npm start` | compile to `dist/` / run |
| `npm run db:migrate` | apply pending SQL migrations from `MIGRATIONS_DIR` |

Layout: `src/<module>/{controller,service,repository port,typeorm adapter,dto}` · `src/common` (errors, filter, cursor) · `src/config` · `src/database` · `test/` (integration).
