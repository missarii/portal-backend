# Infra & ops

## Purpose

Cross-cutting persistence, shared providers, health/metrics, and internal maintenance endpoints that are not product features.

## Location

| Area | Path |
|------|------|
| Prisma module | `src/prisma/` |
| Schema / migrations / seeds | `prisma/` |
| Common (S3, logging, interceptors) | `src/common/` |
| Health | `src/health/` |
| Metrics | `src/metrics/` |
| Internal cleanup / simulate | `src/internal/` |
| Monitoring stack | `monitoring/` |
| One-off scripts | `scripts/` |
| Bootstrap | `src/main.ts`, `src/app.module.ts`, `src/instrument.ts` |

## Audience + auth

Health/metrics: ops. Internal routes: restricted/internal. Common and Prisma: injected into feature services.

## Module / route prefixes

| Area | Prefix (where HTTP) |
|------|---------------------|
| Internal cleanup | `/internal/cleanup` |
| Internal simulate | `/internal/simulate` |
| Health | Terminus health routes (see module) |
| Metrics | Prometheus metrics endpoint (guarded per module) |

## Dependencies

PostgreSQL; Redis; S3; Sentry (optional); Prometheus/Grafana stack under `monitoring/`.

## Related docs

- [INTERNAL_API_DOCUMENTATION.md](../INTERNAL_API_DOCUMENTATION.md)
- [CRON_JOBS_DOCUMENTATION.md](../CRON_JOBS_DOCUMENTATION.md)
- [ENVIRONMENT_VARIABLES_GUIDE.md](../ENVIRONMENT_VARIABLES_GUIDE.md)
- [ENV_FILE_MAINTENANCE.md](../ENV_FILE_MAINTENANCE.md)
- [REALTIME_SSE_GUIDE.md](../REALTIME_SSE_GUIDE.md)
- [PORTAL_DATABASE_DOCUMENTATION.MD](../PORTAL_DATABASE_DOCUMENTATION.MD)
- Env examples: `.env.admin.example`, `.env.monitoring.example`, `.env.s3.example`

## Architecture notes

Keep feature business logic out of `common/` and `internal/`. New shared I/O belongs in `common/`; new product features belong under a product root ([ARCHITECTURE.md](../ARCHITECTURE.md)). Internal module is **partial** — fine as ops tooling; avoid growing it into a feature dumping ground.
