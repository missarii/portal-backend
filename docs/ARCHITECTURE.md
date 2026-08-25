# Architecture

Top-level architecture for the Portal NestJS backend. This document describes how the repo is structured and how request flow works. It does not document domain rules or endpoint contracts — see [FEATURES.md](./FEATURES.md) and [features/](./features/) for module maps, and legacy files under [docs/](./README.md) for historical API detail.

Coding rules (always applied for agents): [`.cursor/rules/`](../.cursor/rules/).

## What this system is

A single NestJS HTTP API that serves multiple client audiences (buyer apps, seller hub, admin, control panel) plus logistics webhooks and internal ops. Persistence is PostgreSQL via Prisma. Background work uses Redis/BullMQ and Nest schedule crons. Files go to S3 through shared providers. Observability includes Pino logging, optional Sentry, Terminus health, and Prometheus metrics.

```mermaid
flowchart TB
  Clients[Clients] --> Nest[NestJS_API]
  Nest --> Features[Feature_Modules]
  Features --> Prisma[Prisma_Postgres]
  Features --> Redis[Redis_BullMQ]
  Features --> S3[S3]
  Features --> Ext[External_SMS_Logistics]
```

## Audiences and auth

| Audience | Guard(s) | Typical location |
|----------|----------|------------------|
| Buyer | `JwtAuthGuard`, `OptionalJwtAuthGuard` | `src/auth/guards/` |
| Seller | `SellerJwtAuthGuard` | `src/partners-auth/ecommerce/guards/` |
| Admin | `AdminJwtAuthGuard` + `AdminRolesGuard` / `@RequireRoles` | `src/admin/auth/guards/` |
| Control panel | `ControlPanelJwtAuthGuard` | `src/control-panel/auth/guards/` |

Rules:

- Apply audience-correct guards on controllers.
- Pass `userId` / role data into services as plain arguments — not Nest `Request` objects.
- Do not mix buyer, seller, admin, or control-panel auth across modules.

Details: [`.cursor/rules/nestjs-auth-guards.mdc`](../.cursor/rules/nestjs-auth-guards.mdc).

## Bootstrap

Entry: [`src/main.ts`](../src/main.ts)

- Loads Sentry instrumentation when configured (`src/instrument.ts`).
- Uses Pino as the Nest logger.
- Global `ValidationPipe`: `whitelist`, `forbidNonWhitelisted`, `transform`.
- CORS allowlist for known web origins; headers include `Authorization`, `x-request-id`, `x-guest-id`.
- Listens on port `3000`.
- Prisma `Decimal` values serialize as numbers in JSON.

Root wiring: [`src/app.module.ts`](../src/app.module.ts)

- Global: `ConfigModule`, `LoggerModule`, optional `SentryModule`, `ScheduleModule`, `BullModule` (Redis), `PrismaModule`, `HealthModule`, `MetricsModule`, `CommonModule`.
- Feature modules are imported as a flat list today. One product parent (`PortalBusinessModule`) already consolidates its children; most ecommerce seller leaves are still registered individually — see [MIGRATION.md](./MIGRATION.md).

## Layers

Dependency direction points inward:

`Controller / DTO` → `Service (use cases)` → `Prisma / common infra`

| Layer | Owns | Does not own |
|-------|------|--------------|
| Controller | Routing, auth guards, response shape | Business rules, Prisma |
| DTO | Validation and API contracts | Domain workflows |
| Service | Use cases and business rules | HTTP plumbing (`Request`, `@Res()`, raw headers) |
| Prisma / infra | Persistence and external I/O | Feature orchestration |
| `src/common/` | Shared cross-cutting providers (e.g. S3) | Feature-specific business logic |

```mermaid
flowchart LR
  Controller --> Service
  Service --> Prisma
  Service --> Common[Common_infra]
```

Related rules:

- [`.cursor/rules/clean-architecture-solid.mdc`](../.cursor/rules/clean-architecture-solid.mdc)
- [`.cursor/rules/separation-of-concerns.mdc`](../.cursor/rules/separation-of-concerns.mdc)
- [`.cursor/rules/nestjs-dto-validation.mdc`](../.cursor/rules/nestjs-dto-validation.mdc)
- [`.cursor/rules/api-response-envelope.mdc`](../.cursor/rules/api-response-envelope.mdc)
- [`.cursor/rules/nestjs-errors-and-config.mdc`](../.cursor/rules/nestjs-errors-and-config.mdc)

### Response contracts

Never return a bare array or bare primitive as the HTTP body. Wrap payloads in a JSON object with a clear resource key (`categories`, `business`, etc.). Prefer typed response DTO classes with `@ApiProperty` and mappers such as `fromPrisma` — not raw Prisma rows.

## Canonical folder layout

**Standard for all new work** (and the target for migrations):

```text
src/{product}/
  {product}.module.ts          # parent: imports/exports feature modules only
  shared/                      # optional cross-feature helpers
  {feature}/
    {feature}.module.ts
    controllers/
    services/
    dto/
```

Reference in this repo: [`src/portal-business/`](../src/portal-business/) — use it as a **layout pattern** (parent module, `shared/`, feature folders), not as a place to copy domain code into docs.

Do **not** use deep legacy trees (e.g. `partner-registration/ecommerce/...`) or flat one-file modules as templates for new features. Naming: [`.cursor/rules/typescript-naming.mdc`](../.cursor/rules/typescript-naming.mdc).

## Cross-cutting concerns

| Concern | Location / notes |
|---------|------------------|
| Prisma | `src/prisma/` — inject `PrismaService` in feature services |
| S3 & shared helpers | `src/common/` |
| Health | `src/health/` (Terminus, including Redis checks) |
| Metrics | `src/metrics/` (Prometheus) |
| Queues | BullMQ via `BullModule`; feature processors live with their modules |
| Crons | `@nestjs/schedule`; inventory in [CRON_JOBS_DOCUMENTATION.md](./CRON_JOBS_DOCUMENTATION.md) |
| Logging | Pino config under `src/common/logging/` |
| Errors | Nest HTTP exceptions from services; optional Sentry filter when `SENTRY_DSN` is set |
| Config | Global `ConfigModule` / `ConfigService` — no hardcoded secrets |
| Monitoring stack | `monitoring/` (Grafana, Loki, Prometheus, Promtail) |

Internal/simulate and cleanup routes live under `src/internal/` — see [features/infra.md](./features/infra.md).

## Current vs target shape

| Aspect | Today (common) | Target |
|--------|----------------|--------|
| Product root | Often missing; many leaves in `AppModule` | Parent `{product}.module.ts` |
| Nesting | Deep channel folders (`.../ecommerce/...`) | Shallow `src/{product}/{feature}/` |
| Feature folders | Mixed: some `controllers/`/`services/`/`dto/`, some flat | Always that trio |
| Responses | Mixed raw / ad hoc objects | Named envelopes + response DTOs |
| Auth | Generally separated by audience | Keep separated; never cross-wire |

Migration playbook: [MIGRATION.md](./MIGRATION.md). Feature inventory: [FEATURES.md](./FEATURES.md).
