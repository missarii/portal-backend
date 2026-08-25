# Portal Backend

NestJS marketplace API for Portal (Sri Lanka): buyer commerce, seller hub, admin tools, control-panel payouts, logistics integrations, and additional product modules.

Stack: NestJS, PostgreSQL + Prisma, Redis + BullMQ, AWS S3, Pino, Sentry, Prometheus/Terminus health.

## Documentation

| Doc | Description |
|-----|-------------|
| [docs/README.md](./docs/README.md) | Docs hub and legacy API index |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | System architecture and layering |
| [docs/FEATURES.md](./docs/FEATURES.md) | Feature inventory (`src/` map) |
| [docs/MIGRATION.md](./docs/MIGRATION.md) | Migrate legacy modules to canonical layout |
| [docs/features/](./docs/features/) | Short per-area feature sheets |

Agent coding rules: [`.cursor/rules/`](./.cursor/rules/).

## Quick start

```bash
npm install
npx prisma generate
npx prisma migrate dev
npm run start:dev
```

Server: `http://localhost:3000`

Requirements: Node `>=20`, npm `>=10`. Configure env (see [docs/ENVIRONMENT_VARIABLES_GUIDE.md](./docs/ENVIRONMENT_VARIABLES_GUIDE.md) and `.env.*.example` files).

### Useful scripts

| Script | Purpose |
|--------|---------|
| `npm run start:dev` | Watch mode |
| `npm run build` | Compile |
| `npm run db:seed` | Seed reference data |
| `npm run test` / `npm run test:e2e` | Unit / e2e tests |

## Audiences

| Audience | Typical route prefixes | Auth |
|----------|------------------------|------|
| Buyer | `/auth`, `/cart`, `/marketplace`, `/purchases`, … | Buyer JWT |
| Seller | `/partners/ecommerce/...`, `/seller/media-center/...` | Seller JWT |
| Admin | `/admin/...` | Admin JWT + roles |
| Control panel | `/control-panel/...` | CP JWT |
| Ops / webhooks | `/internal/...`, `/webhook/...`, `/health`, `/metrics` | Varies |

Full module map: [docs/FEATURES.md](./docs/FEATURES.md).

## Architecture (short)

- Controllers bind DTOs and call services; services own use cases; Prisma and shared infra stay behind services.
- **New work** uses product → feature folders (`controllers/` / `services/` / `dto/`). See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) and [docs/MIGRATION.md](./docs/MIGRATION.md).
- Canonical layout reference in source: `src/portal-business/`.

## Repo layout

```text
src/           NestJS application
prisma/        Schema, migrations, seeds
docs/          Architecture, features, migration, legacy API notes
monitoring/    Grafana / Loki / Prometheus stack
test/          e2e
scripts/       One-off maintenance scripts
```
