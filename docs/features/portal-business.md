# Portal Business (product shell)

## Purpose

Canonical **product → feature** Nest layout used as the architectural reference for new work and migrations. This sheet documents structure and feature names only — not domain rules or API payloads.

## Location

`src/portal-business/`

```text
portal-business/
  portal-business.module.ts    # parent: wires children only
  shared/
  categories/
  media/
  registration/
  internal/
```

Each feature: `{feature}.module.ts` + `controllers/` + `services/` + `dto/`.

## Audience + auth

Buyer JWT on authenticated features (media, registration). Categories are public. Internal routes are ops-scoped. Does **not** use seller KYC auth.

## Module / route prefixes

| Feature | Prefix |
|---------|--------|
| Categories | `/portal-business/categories` |
| Media | `/portal-business/me/media?businessId=` |
| Registration | `/portal-business/registration` (list/create); `/portal-business/registration/:businessId` (+ step routes) |
| Internal | `/portal-business/internal` |

One buyer may own **multiple** listings (`Business.ownerUserId` is non-unique). Registration and media APIs require a public `businessId` (`PP-LK-BS-...`) to target a listing.

Parent module: `PortalBusinessModule` (single import in `AppModule`).

## Dependencies

Prisma; buyer `AuthModule` where guarded; `shared/` helpers; `CommonModule` for uploads; seed script `npm run db:seed:portal-business`.

## Related docs

- Layout rules: [ARCHITECTURE.md](../ARCHITECTURE.md), [MIGRATION.md](../MIGRATION.md)
- [`.cursor/rules/clean-architecture-solid.mdc`](../../.cursor/rules/clean-architecture-solid.mdc)
- [`.cursor/rules/api-response-envelope.mdc`](../../.cursor/rules/api-response-envelope.mdc)

No dedicated legacy API dump for this product in `docs/` yet; follow response-DTO patterns in feature `dto/` folders when extending.

## Architecture notes

**Status:** canonical — copy this **folder and module wiring pattern** for new products. When migrating legacy ecommerce modules, aim for the same parent + feature shape without importing this product’s domain code. See [MIGRATION.md](../MIGRATION.md).
